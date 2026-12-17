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
    if (typeof window.getFavourites === 'function') {
      return window.getFavourites() || [];
    }
    return [];
  }

  function readRecentPlays() {
    try {
      if (typeof window.getRecentPlays === 'function') {
        return window.getRecentPlays() || [];
      }
      return [];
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
      return 0;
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
    const fallbackImg = window.JarcadeStorage?.thumbSrc?.(game) || 'images/icon.webp';
    const art = window.JarcadeGameArt?.get({ ...game, uploadId: extractUploadId(game) }, 'card');
    const img = esc(art?.src || fallbackImg);
    const jar = esc(game.jar || '');
    const className = esc(game.className || '');
    const canvasSize = esc(game.canvasSize || 'size-240x320');
    const uploadId = esc(extractUploadId(game) || '');
    const playable = !!(uploadId || jar || game.play || game.onclick);
    const href = playable ? '#' : 'games.html';
    const onClick = playable
      ? 'onclick="event.preventDefault(); window.playProfileGame(this); return false;"'
      : '';
    const playBadge = playable
      ? '<span class="profile-card-play" aria-hidden="true"><i class="fa-solid fa-play"></i></span>'
      : '';

    return `
      <a class="profile-card${playable ? ' is-playable' : ''}" href="${href}" ${onClick}
         data-name="${name}"
         data-jar="${jar}"
         data-class-name="${className}"
         data-canvas-size="${canvasSize}"
         data-upload-id="${uploadId}"
         data-play="${esc(game.play || game.onclick || '')}">
        <div class="profile-card-thumb">
          <img loading="lazy" decoding="async" src="${img}" alt="${name}"${art ? ` data-art-fallback="${esc(fallbackImg)}"` : ''}>
          ${playBadge}
        </div>
        <h3 class="profile-card-title">${name}</h3>
      </a>`;
  }

  function extractUploadId(game) {
    if (game?.uploadId) return String(game.uploadId);
    const play = String(game?.play || game?.onclick || '');
    const match = play.match(/JarcadeUploads(?:\?\.)?\.play\(['"]([^'"]+)['"]\)/i);
    return match ? match[1] : '';
  }

  window.playProfileGame = function playProfileGame(el) {
    const card = el?.closest?.('.profile-card') || el;
    if (!card) return;

    const uploadId = card.getAttribute('data-upload-id') || '';
    const jar = card.getAttribute('data-jar') || '';
    const className = card.getAttribute('data-class-name') || '';
    const canvasSize = card.getAttribute('data-canvas-size') || 'size-240x320';
    const play = card.getAttribute('data-play') || '';

    if (uploadId && window.JarcadeUploads?.play) {
      window.JarcadeUploads.play(uploadId);
      return;
    }

    const { playArgs } = window.JarcadeCards.storedLaunch({ jar, className, canvasSize, play });
    if (playArgs?.length) {
      window.requestPlayGame(...playArgs);
      return;
    }

    if (typeof window.showNotification === 'function') {
      window.showNotification('This game can’t be launched from here yet.', 'info');
    }
  };

  function fillGrid(id, games) {
    const grid = document.getElementById(id);
    if (!grid) return;
    const markup = games.map(cardHTML).join('');
    if (grid.profileCardMarkup === markup) return;
    grid.profileCardMarkup = markup;
    grid.innerHTML = markup;
    grid.querySelectorAll('img[data-art-fallback]').forEach((image) => {
      image.addEventListener('error', () => { image.src = image.dataset.artFallback; }, { once: true });
    });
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
        if (img.getAttribute('src') !== photo) img.src = photo;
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

  function viewedUserId() {
    try {
      return new URLSearchParams(window.location.search).get('user')?.trim() || '';
    } catch {
      return '';
    }
  }

  function sameId(a, b) {
    const left = String(a || '').trim().toLowerCase();
    const right = String(b || '').trim().toLowerCase();
    return !!left && !!right && left === right;
  }

  function userIdOf(game) {
    return window.JarcadeSocial?.uploaderIdFrom?.(game)
      || game?.userId
      || (String(game?.owner || '').startsWith('user-') ? String(game.owner).slice(5) : '');
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element && element.textContent !== value) element.textContent = value;
  }

  function fillIdentity(user, isOwn) {
    const name = displayName(user);
    const initials = applyAvatar(user);
    const role = user?.role || (user?.official ? 'Official' : 'Player');
    const bio = (user?.bio || '').trim();

    setText('profileAvatarInitials', initials);
    setText('profileDisplayName', name);
    setText('profileBio', bio || (isOwn ? 'No bio yet — tell the arcade a little about you.' : `${name} has not added a bio yet.`));
    setText('profileLibraryLabel', isOwn ? 'Favourites' : 'Role');
    setText('profileEmail', isOwn ? (user?.email || '—') : 'Hidden');
    setText('profileRoleAbout', role);
    setText('profileAboutText', bio || (isOwn ? `${name} is playing classic J2ME games on JARCADE.` : `${name} shares classic J2ME games on JARCADE.`));
    setText('profileJoined', formatJoinDate(user?.joinedAt || user?.createdAt));
    applyOwnerChrome(user, isOwn);
  }

  function fillLibrary(user, isOwn, syncPending = false) {
    const name = displayName(user);
    const settings = window.JarcadeSettings?.get?.() || {};
    const favs = isOwn ? readFavourites() : [];
    const recent = isOwn ? readRecentPlays() : [];
    const theirUploads = isOwn ? [] : (
      window.JarcadeUploads?.getByUser?.(user?.id) ||
      (window.JarcadeUploads?.getAll?.() || []).filter(g => userIdOf(g) === user?.id)
    );
    const uploads = isOwn ? readUploadsCount() : theirUploads.length;
    const count = (value) => syncPending && !value ? '—' : String(value);

    setText('profileStatPlayed', count(isOwn ? recent.length : uploads));
    setText('profileStatUploads', count(uploads));
    setText('profileStatRank', isOwn ? count(favs.length) : (user?.official ? 'Official' : 'Player'));
    setText('profileStatSessions', count(isOwn ? recent.length : uploads));
    setText('profileStatHighScores', count(favs.length));
    setText('profileStatUploadsPanel', count(uploads));

    const playedLabel = document.querySelector('#profileStatPlayed')?.closest('.profile-stat')?.querySelector('.profile-stat-label');
    if (playedLabel) playedLabel.textContent = isOwn ? 'Recently played' : 'Games shared';
    document.getElementById('profileStatPlayed').closest('.profile-stat').hidden = !isOwn;

    fillGrid('profileGamesGrid', isOwn ? recent : theirUploads.map((g) => ({
      name: g.name,
      img: g.thumbnail || 'images/images (7).jfif',
      uploadId: g.id || '',
      jar: g.fileName || g.jar || '',
      play: g.id ? `JarcadeUploads.play('${g.id}')` : '',
    })));
    fillGrid('profileFavGrid', (favs.length ? favs : []).map((f) => ({
      name: f.name,
      img: f.img,
      play: f.onclick || f.play || '',
      jar: Array.isArray(f.playArgs) ? f.playArgs[0] : (f.jar || ''),
      className: Array.isArray(f.playArgs) ? f.playArgs[1] : (f.className || ''),
      canvasSize: Array.isArray(f.playArgs) ? f.playArgs[2] : (f.canvasSize || ''),
    })));

    const gamesEmpty = document.getElementById('profileGamesEmpty');
    if (gamesEmpty) {
      if (!isOwn) {
        gamesEmpty.textContent = syncPending ? 'Loading uploaded games…' : 'This player has not published a game yet.';
        gamesEmpty.hidden = theirUploads.length > 0;
      } else {
        try {
          if (settings.privatePlayHistory) {
            gamesEmpty.textContent = 'Play history is private — change this in Settings.';
            gamesEmpty.hidden = false;
          } else {
            gamesEmpty.textContent = syncPending ? 'Loading recent games…' : 'No recent plays yet — jump into a game from the arcade.';
            gamesEmpty.hidden = recent.length > 0;
          }
        } catch {
          gamesEmpty.hidden = recent.length > 0;
        }
      }
    }

    const favEmpty = document.getElementById('profileFavEmpty');
    if (favEmpty) {
      favEmpty.textContent = syncPending ? 'Loading favourites…' : 'No favourites yet — heart games from the arcade to collect them here.';
      favEmpty.hidden = favs.length > 0;
    }

    const uploadsCard = document.querySelector('#panel-uploads .profile-empty-card p');
    if (uploadsCard) {
      if (!isOwn) {
        uploadsCard.textContent = `${name} shares games with the arcade from this profile.`;
      } else {
        try {
          uploadsCard.textContent = settings.privateUploads
            ? 'Your uploads are private — they stay off the public arcade feed. Manage this in Settings.'
            : 'Upload your favourite J2ME jars and grow the arcade.';
        } catch {
          /* keep default copy */
        }
      }
    }

  }

  function applyOwnerChrome(user, isOwn) {
    const me = window.JarcadeAuth?.getUser?.();
    const own = !!(isOwn
      || sameId(user?.id, me?.id)
      || sameId(user?.email, me?.email));
    const editBtn = document.getElementById('profileEditBtn');
    const friendBtn = document.getElementById('profileFriendBtn');
    const gamesTab = document.querySelector('.profile-tab[data-tab="games"]');
    const emailRow = document.getElementById('profileEmail')?.closest('div');
    document.querySelectorAll('.profile-tab[data-tab="favourites"], .profile-tab[data-tab="stats"]').forEach((tab) => {
      tab.hidden = !own;
    });
    if (gamesTab) gamesTab.textContent = own ? 'Games' : 'Uploaded games';
    if (editBtn) editBtn.hidden = !own;
    if (emailRow) emailRow.hidden = !own;
    const uploadCta = document.querySelector('#panel-uploads .profile-empty-card a');
    if (uploadCta) uploadCta.hidden = !own;

    if (!friendBtn) return;
    const official = sameId(user?.id, 'jarcade') || user?.official;
    friendBtn.hidden = own || official;
    friendBtn.dataset.userId = user?.id || '';
    if (friendBtn.hidden) {
      friendBtn.classList.remove('is-friend');
      return;
    }
    syncFriendButton(user, friendBtn);
  }

  async function syncFriendButton(user, friendBtn) {
    if (!friendBtn || friendBtn.hidden) return;
    const label = document.getElementById('profileFriendLabel');
    const icon = friendBtn.querySelector('i');
    const loggedIn = !!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id);
    if (!loggedIn) {
      friendBtn.classList.remove('is-friend');
      if (label) label.textContent = 'Log in to add friend';
      if (icon) icon.className = 'fa-solid fa-user-plus';
      return;
    }
    const friends = await window.JarcadeSocial?.listFriends?.() || [];
    const added = friends.some((f) => f.id === user?.id);
    friendBtn.classList.toggle('is-friend', added);
    if (label) label.textContent = added ? 'Friends' : 'Add friend';
    if (icon) icon.className = added ? 'fa-solid fa-user-check' : 'fa-solid fa-user-plus';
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
        fillIdentity(user, true);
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
    const friendBtn = document.getElementById('profileFriendBtn');
    friendBtn?.addEventListener('click', async () => {
      const userId = friendBtn.dataset.userId;
      if (!userId) return;
      if (!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id)) {
        if (typeof window.showNotification === 'function') {
          window.showNotification('Sign in to add friends', 'info');
        } else {
          window.JarcadeAuth?.showAuthError?.('Sign in to add friends');
        }
        window.location.href = 'login.html';
        return;
      }
      const label = document.getElementById('profileFriendLabel')?.textContent || '';
      window.JarcadeAuth?.setButtonLoading?.(friendBtn, true, 'Saving…');
      try {
        if (friendBtn.classList.contains('is-friend') || /^friends$/i.test(label)) {
          await window.JarcadeSocial.removeFriend(userId);
          window.JarcadeAuth?.showAuthSuccess?.('Removed from friends.');
        } else {
          const profile = {
            id: userId,
            display: document.getElementById('profileDisplayName')?.textContent,
            initials: document.getElementById('profileAvatarInitials')?.textContent,
          };
          await window.JarcadeSocial.addFriend(userId, profile);
          window.JarcadeAuth?.showAuthSuccess?.('Friend added. You will be notified when they upload a game.');
        }
      } catch (err) {
        window.JarcadeAuth?.showAuthError?.(err.message || 'Could not update friends.');
      } finally {
        window.JarcadeAuth?.setButtonLoading?.(friendBtn, false);
      }
      await syncFriendButton({ id: userId }, friendBtn);
    });
  }

  async function boot() {
    const auth = window.JarcadeAuth;
    const viewId = viewedUserId();
    let user = null;
    let own = false;
    let signedInReady = false;
    let uploadsReady = false;
    let publicAttempt = null;

    initTabs();
    initActions();
    document.body.classList.add('is-ready');

    const drawLibrary = () => {
      if (user) fillLibrary(user, own, own ? !signedInReady : !uploadsReady);
    };
    const show = (profile, isOwn) => {
      user = profile;
      own = isOwn;
      fillIdentity(user, own);
      drawLibrary();
    };
    const cached = auth?.getToken?.() ? auth.getUser?.() : null;
    if (cached?.id && (!viewId || sameId(viewId, cached.id))) show(cached, true);
    else if (viewId) {
      // No private chrome while a public profile is loading.
      applyOwnerChrome({ id: viewId, official: true }, false);
      publicAttempt = Promise.resolve(window.JarcadeSocial?.getPublicProfile?.(viewId)).catch(() => null);
      void publicAttempt.then(profile => {
        if (profile && !own) show(profile, false);
      });
    }

    document.addEventListener('jarcade:auth-changed', () => {
      const live = auth?.getToken?.() ? auth.getUser?.() : null;
      if (live?.id && (!viewId || sameId(viewId, live.id))) {
        show(live, true);
      } else if (own) {
        // An expired or changed session must not leave private details on screen.
        show({ display: 'Player' }, false);
        if (!viewId) window.location.replace('login.html');
      } else if (user) {
        applyOwnerChrome(user, false);
      }
    });
    document.addEventListener('jarcade:library-changed', drawLibrary);
    window.addEventListener('jarcade:uploads-changed', () => {
      uploadsReady = true;
      drawLibrary();
    });

    // Auth and uploads already restore independently; never refresh /auth/me here.
    await auth?.whenReady?.().catch(() => {});
    signedInReady = true;

    const me = auth?.getToken?.() ? auth.getUser?.() : null;
    if (me?.id && (!viewId || sameId(viewId, me.id))) {
      show(me, true);
      return;
    }
    if (!viewId) {
      window.location.replace('login.html');
      return;
    }
    if (user?.id && !own) return;
    let profile = await publicAttempt;
    if (!profile) {
      try {
        // Retry once now that the auth module has chosen a reachable API.
        profile = await window.JarcadeSocial?.getPublicProfile?.(viewId);
      } catch (err) {
        auth?.showAuthError?.(err.message || 'Could not load that profile.');
      }
    }
    if (!own) show(profile || { id: viewId, display: 'Player', bio: '', role: 'Player' }, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
