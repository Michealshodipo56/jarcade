function playGame(jar, className, canvasSize = 'size-no', platform = 'desktop') {
  const isLocalJar = !!currentPendingGame?.localJar;
  const storageUrl = currentPendingGame?.storageUrl || '';
  const r2Available = !isLocalJar && !!(storageUrl || window.JarcadeStorage?.hasGame?.(jar, platform));
  const r2Url = r2Available
    ? (storageUrl || window.JarcadeStorage.gameUrl(jar, platform))
    : '';

  setBackgroundMotionPaused(true);

  const isMobile = platform === 'mobile';
  const baseUrl = isMobile ? 'java/mobile.html' : 'java/main.html';
  const profile = window.JarcadeDisplayProfiles?.resolve({
    canvasSize,
    jar: currentPendingGame?.fileName || jar,
    platform,
  }) || {
    canvasSize,
    rotate: null,
    gameresize: 'resize-1',
  };

  const launch = (href) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.location.assign(href);
      });
    });
  };

  const withProfile = (url) => {
    const sourceJar = currentPendingGame?.fileName || jar;
    let href = `${url}&gamepad=1&canvasSize=${encodeURIComponent(profile.canvasSize)}&gameresize=${encodeURIComponent(profile.gameresize)}&storageProfile=${encodeURIComponent(getGameStorageProfile(jar, className))}`;
    href += '&adaptive=1';
    if (typeof currentPendingGame?.touch === 'boolean') href += currentPendingGame.touch ? '&touch=1' : '&touch=0';
    if (sourceJar) href += `&sourceJar=${encodeURIComponent(sourceJar)}`;
    if (profile.rotate) href += `&rotate=${encodeURIComponent(profile.rotate)}`;
    const launchUrl = new URL(href, window.location.href);
    window.JarcadeDisplayProfiles?.applyPlayerPreferences(launchUrl.searchParams, platform);
    return launchUrl.href;
  };

  const localLaunch = () => {
    let url = isLocalJar
      ? `${baseUrl}?localjar=${encodeURIComponent(jar)}`
      : `${baseUrl}?jars=jar/${jar}`;
    if (className && !isLocalJar) url += `&midletClassName=${className}`;
    launch(withProfile(url));
  };

  // ☁️ Cloud Download + IndexedDB Cache Launcher
  if (window.JarcadeLauncher && !isLocalJar) {
    window.JarcadeLauncher.play({
      jar,
      midlet: className,
      canvasSize,
      platform,
      name: currentPendingGame?.title || currentPendingGame?.name || jar.replace(/\.jar$/i, ''),
      thumbnail: window.JarcadeStorage?.thumbSrc?.({
        name: currentPendingGame?.title || currentPendingGame?.name,
        jar: currentPendingGame?.fileName || jar,
        thumbnail: currentPendingGame?.img,
      }) || currentPendingGame?.img || '',
      localFallback: true,
      adaptive: true,
      touch: currentPendingGame?.touch,
      storageProfile: getGameStorageProfile(jar, className),
    });
    return;
  }

  if (r2Url && window.JarcadeUploads?.installJarBuffer) {
    window.JarcadeStorage.fetchJar(r2Url)
      .then((buffer) => window.JarcadeUploads.installJarBuffer(jar, buffer))
      .then(() => launch(withProfile(`${baseUrl}?localjar=${encodeURIComponent(jar)}`)))
      .catch(() => localLaunch());
    return;
  }

  localLaunch();
}

const JarcadeJars = {
  _set: null,
  _loading: null,

  load() {
    if (!this._loading) {
      this._loading = fetch('java/jar/manifest.json')
        .then((response) => (response.ok ? response.json() : { jars: [] }))
        .then((data) => {
          this._set = new Set((data.jars || []).map((jar) => String(jar).toLowerCase()));
          document.dispatchEvent(new CustomEvent('jarcade:jars-ready'));
        })
        .catch(() => {
          this._set = new Set();
          document.dispatchEvent(new CustomEvent('jarcade:jars-ready'));
        });
    }
    return this._loading;
  },

  isLoaded() {
    return this._set instanceof Set;
  },

  has(jar) {
    if (!jar) return false;
    const name = String(jar).toLowerCase().replace(/^.*\//, '');
    return (
      (this._set instanceof Set && this._set.has(name))
      || !!window.JarcadeStorage?.hasGame?.(jar)
      || !!findPublishedGame(jar)
    );
  },

  canPlay(jar, _className, _canvasSize, mobileJar = null, _mobileClassName = null, _mobileCanvasSize = null) {
    if (findPublishedGame(jar) || findPublishedGame(mobileJar)) return true;
    if (!this.isLoaded()) return true;
    const desktopOk = this.has(jar);
    const mobileOk = mobileJar ? this.has(mobileJar) : desktopOk;
    return desktopOk || mobileOk;
  },

  platformAvailable(platform, game) {
    if (!game) return false;
    const pub = findPublishedGame(game.jar) || findPublishedGame(game.mobileJar);
    const devices = game.devices || pub?.devices;
    if (Array.isArray(devices) && devices.length && !devices.includes(platform)) return false;
    if (findPublishedGame(game.jar) || findPublishedGame(game.mobileJar)) return true;
    if (!this.isLoaded()) return true;
    if (platform === 'mobile' && game.mobileJar) return this.has(game.mobileJar);
    return this.has(game.jar);
  },
};

window.JarcadeJars = JarcadeJars;

const PUBLISHED_CATALOG_STORAGE_KEY = 'jarcade_published_catalog_records';
const publishedState = { games: [], byJar: new Map(), hiddenJars: new Set(), hiddenTitles: new Set(), policies: {}, loading: null };

function isCatalogJarHidden(jar) {
  if (!jar) return false;
  const filename = String(jar).toLowerCase().replace(/^.*[/\\]/, '');
  const alias = JAR_ALIASES[filename]?.toLowerCase();
  return publishedState.hiddenJars.has(filename) || publishedState.hiddenJars.has(alias);
}
function catalogEntryId(category, name) {
  return 'catalog-' + String(category).toLowerCase().replace(/[^a-z0-9]+/g, '-')
    + '-' + String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function localPublishedGames() {
  try {
    const records = JSON.parse(localStorage.getItem(PUBLISHED_CATALOG_STORAGE_KEY) || '[]');
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

function findPublishedGame(jar) {
  if (!jar) return null;
  const key = String(jar).toLowerCase().replace(/^.*[/\\]/, '');
  return publishedState.byJar.get(key)
    || publishedState.byJar.get(key.replace(/\.jar$/i, ''))
    || null;
}

function loadPublishedGames() {
  if (!publishedState.loading) {
    publishedState.loading = (async () => {
      await window.JarcadeAuth?.selectHealthyApi?.();
      const base = String(window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || '').replace(/\/$/, '');
      return Promise.all([
      fetch('games/published.json').then(response => response.ok ? response.json() : { games: [] }),
      fetch(base + '/catalog-policy', { cache: 'no-store' }).then(response => response.ok ? response.json() : { policies: {} }).catch(() => ({ policies: {} })),
      ]);
    })().then(([data, policy]) => {
        publishedState.policies = policy.policies || {};
        const merged = new Map((data.games || []).map((game) => [String(game.jar || game.id || '').toLowerCase(), game]));
        localPublishedGames().forEach((game) => {
          const key = String(game.jar || game.id || '').toLowerCase();
          if (key) merged.set(key, { ...(merged.get(key) || {}), ...game });
        });
        const quarantined = new Set(data.quarantinedJars || []);
        const hidden = game => quarantined.has(game.jar) || ['paused', 'blocked'].includes(publishedState.policies[game.id]?.status);
        const hiddenGames = [...(data.games || []), ...merged.values()].filter(hidden);
        const hiddenJars = hiddenGames.map(game => game.jar);
        const retiredJars = Array.isArray(data.retiredJars) ? data.retiredJars : [];
        publishedState.hiddenJars = new Set([...hiddenJars, ...retiredJars].filter(Boolean).map(jar => String(jar).toLowerCase()));
        publishedState.hiddenTitles = new Set(hiddenGames.map(game => catalogEntryId(game.category || 'general', game.name)));
        for (const [key, game] of merged) {
          const platform = publishedState.policies[game.id]?.platform;
          if (platform === 'desktop' || platform === 'both') {
            merged.set(key, { ...game, devices: normalizeSupportedDevices(platform), touch: platform === 'both' });
          }
        }
        publishedState.games = Array.from(merged.values()).filter(game => !hidden(game) &&
          !publishedState.hiddenJars.has(String(game.jar || '').toLowerCase()));
        publishedState.byJar.clear();
        publishedState.games.forEach((game) => {
          publishedState.byJar.set(String(game.jar || '').toLowerCase(), game);
          publishedState.byJar.set(String(game.id || '').toLowerCase(), game);
        });
        document.dispatchEvent(new CustomEvent('jarcade:published-ready'));
      })
      .catch(() => {
        publishedState.games = [];
        document.dispatchEvent(new CustomEvent('jarcade:published-ready'));
      });
  }
  return publishedState.loading;
}

function preferredPlayPlatform(devices) {
  const list = Array.isArray(devices) && devices.length ? devices : ['mobile', 'desktop'];
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.innerWidth <= 820;
  const want = (coarse || narrow) ? 'mobile' : 'desktop';
  return list.includes(want) ? want : list[0];
}

function isMobilePlayDevice() {
  const { userAgent, userAgentData, platform, maxTouchPoints } = navigator;
  return userAgentData?.mobile === true
    || userAgentData?.platform === 'Android'
    || /Android|iPhone|iPad|iPod/i.test(userAgent)
    || (platform === 'MacIntel' && maxTouchPoints > 1);
}

function normalizeSupportedDevices(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map((item) => String(item).toLowerCase()).filter((item) => item === 'mobile' || item === 'desktop'))];
  }
  const platform = String(value || '').toLowerCase();
  if (platform === 'both' || platform === 'all') return ['mobile', 'desktop'];
  if (platform === 'mobile' || platform === 'desktop') return [platform];
  return [];
}

window.JarcadePublished = {
  load: loadPublishedGames,
  find: findPublishedGame,
  all: () => publishedState.games,
  policy: id => publishedState.policies[id] || null,
  isJarHidden: isCatalogJarHidden,
  isTitleHidden: (category, name) => publishedState.hiddenTitles.has(catalogEntryId(category, name))
    || /^the simpsons arcade$/i.test(String(name || '').trim()),
  catalogEntryId,
};

async function requestPlayGame(jar, className, canvasSize, mobileJar = null, mobileClassName = null, mobileCanvasSize = null) {
  await Promise.allSettled([window.JarcadeJars.load(), loadPublishedGames()]);
  if (isCatalogJarHidden(jar) || isCatalogJarHidden(mobileJar) ||
      (window.JarcadeJars.isLoaded() && !window.JarcadeJars.canPlay(jar, className, canvasSize, mobileJar, mobileClassName, mobileCanvasSize))) {
    if (typeof showNotification === 'function') {
      showNotification('This game is not available yet.', 'info');
    }
    return;
  }
  openChoiceModal(jar, className, canvasSize, mobileJar, mobileClassName, mobileCanvasSize);
}

window.requestPlayGame = requestPlayGame;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    JarcadeJars.load();
    loadPublishedGames();
  });
} else {
  JarcadeJars.load();
  loadPublishedGames();
}

const DEVICE_ID_STORAGE_KEY = 'jarcadeDeviceId';

function getDeviceId() {
  let deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);

  if (!deviceId) {
    if (window.crypto && crypto.randomUUID) {
      deviceId = crypto.randomUUID();
    } else {
      deviceId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
  }

  return deviceId;
}

function slugify(value) {
  return String(value || 'game')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'game';
}

function getGameStorageProfile(jar, className) {
  const user = window.JarcadeAuth?.getUser?.();
  if (user?.id) {
    return `user-${user.id}-${slugify(jar)}-${slugify(className || 'default')}`;
  }
  return `device-${getDeviceId()}-${slugify(jar)}-${slugify(className || 'default')}`;
}

let categoryScrollPaused = false;

function setBackgroundMotionPaused(paused) {
  document.body.classList.toggle('motion-paused', paused);
}

function syncModalState() {
  const active = !!document.querySelector('.modal.show');
  document.body.classList.toggle('modal-open', active);
  categoryScrollPaused = active;
  setBackgroundMotionPaused(active);
}

window.syncModalState = syncModalState;

function toggleDropdown() {
  document.getElementById("categoryDropdown").classList.toggle("show");
}

let favouritesList = [];
let favouriteIdSet = new Set();
let favouritesSyncPromise = null;

function clearFavouritesCache() {
  favouritesList = [];
  favouriteIdSet = new Set();
  favouritesSyncPromise = null;
}

window.clearFavouritesCache = clearFavouritesCache;

function rebuildFavouriteIdSet(list) {
  favouriteIdSet = new Set(
    (Array.isArray(list) ? list : [])
      .map((g) => String(g.gameId || g.id || '').trim())
      .filter(Boolean)
  );
}

async function syncFavouritesFromServer() {
  if (!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id)) {
    clearFavouritesCache();
    applyFavouriteHearts(document);
    return [];
  }

  if (favouritesSyncPromise) return favouritesSyncPromise;

  favouritesSyncPromise = (async () => {
    try {
      const games = await JarcadeAuth.fetchFavourites();
      favouritesList = Array.isArray(games) ? games : [];
      rebuildFavouriteIdSet(favouritesList);
      applyFavouriteHearts(document);
      return favouritesList;
    } catch (err) {
      favouritesList = [];
      favouriteIdSet = new Set();
      throw err;
    } finally {
      favouritesSyncPromise = null;
    }
  })();

  return favouritesSyncPromise;
}

window.syncFavouritesFromServer = syncFavouritesFromServer;

let recentPlaysList = [];
let recentPlaysSyncPromise = null;

function clearRecentPlaysCache() {
  recentPlaysList = [];
  recentPlaysSyncPromise = null;
}

window.clearRecentPlaysCache = clearRecentPlaysCache;

async function syncRecentPlaysFromServer() {
  if (!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id)) {
    clearRecentPlaysCache();
    return [];
  }
  if (recentPlaysSyncPromise) return recentPlaysSyncPromise;

  recentPlaysSyncPromise = (async () => {
    try {
      const games = await JarcadeAuth.fetchRecentPlays();
      recentPlaysList = Array.isArray(games) ? games : [];
      return recentPlaysList;
    } catch {
      recentPlaysList = [];
      return [];
    } finally {
      recentPlaysSyncPromise = null;
    }
  })();

  return recentPlaysSyncPromise;
}

window.syncRecentPlaysFromServer = syncRecentPlaysFromServer;

function getRecentPlays() {
  return recentPlaysList.slice();
}

window.getRecentPlays = getRecentPlays;

function getFavourites() {
  return favouritesList.slice();
}

function isGameFavourited(gameId) {
  return favouriteIdSet.has(String(gameId || '').trim());
}

function getGameFavouriteKey(gameCard) {
  if (typeof getGameStarKey === 'function') return getGameStarKey(gameCard);
  return slugify(gameCard?.querySelector('.name')?.textContent || 'game');
}

function setFavouriteState(element, isFavourite) {
  if (!element) return;
  element.classList.toggle('fa-regular', !isFavourite);
  element.classList.toggle('fa-solid', isFavourite);
  element.classList.toggle('active', isFavourite);
  if (element.tagName === 'BUTTON') element.setAttribute('aria-pressed', String(isFavourite));
}

function applyFavouriteHearts(scope) {
  const root = scope instanceof Element ? scope : document;
  root.querySelectorAll('.game').forEach((card) => {
    const heart = card.querySelector('.favourite-icon');
    if (!heart) return;
    const gameId = getGameFavouriteKey(card);
    card.dataset.starKey = card.dataset.starKey || gameId;
    heart.dataset.gameId = gameId;
    setFavouriteState(heart, isGameFavourited(gameId));
  });
}

window.applyFavouriteHearts = applyFavouriteHearts;
window.getFavourites = getFavourites;
window.isGameFavourited = isGameFavourited;

async function toggleFavourite(element) {
  const gameCard = element.closest('.game');
  if (!gameCard) return;

  if (!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id)) {
    if (typeof showNotification === 'function') {
      showNotification('Sign in to save favourites', 'info');
    }
    window.location.href = 'login.html';
    return;
  }

  const gameName = gameCard.querySelector('.name')?.innerText || 'Game';
  const gameImg = gameCard.querySelector('img')?.src || '';
  const playOverlay = gameCard.querySelector('.play-overlay');
  const uploadId = gameCard.dataset.uploadId;
  const onclickAttr = uploadId && /^[\w-]+$/.test(uploadId)
    ? `JarcadeUploads.play('${uploadId}')`
    : playOverlay?.getAttribute('onclick') || '';
  let playArgs = null;
  if (playOverlay?.dataset.playArgs) {
    try {
      playArgs = JSON.parse(playOverlay.dataset.playArgs);
    } catch {
      playArgs = null;
    }
  }

  const gameId = element.dataset.gameId || getGameFavouriteKey(gameCard);
  const wasFavourited = isGameFavourited(gameId);
  const nextFavourited = !wasFavourited;

  setFavouriteState(element, nextFavourited);
  if (nextFavourited) favouriteIdSet.add(gameId);
  else favouriteIdSet.delete(gameId);

  try {
    if (nextFavourited) {
      await JarcadeAuth.addFavourite({
        gameId,
        name: gameName,
        img: gameImg,
        onclick: onclickAttr,
        playArgs,
      });
      const existing = favouritesList.findIndex((g) => g.gameId === gameId);
      const item = {
        gameId,
        name: gameName,
        img: gameImg,
        onclick: onclickAttr,
        playArgs: Array.isArray(playArgs) ? playArgs : [],
      };
      if (existing >= 0) favouritesList[existing] = { ...favouritesList[existing], ...item };
      else favouritesList.unshift(item);
    } else {
      await JarcadeAuth.removeFavourite(gameId);
      favouritesList = favouritesList.filter((g) => g.gameId !== gameId);
    }
    rebuildFavouriteIdSet(favouritesList);
    applyFavouriteHearts(document);
  } catch (err) {
    setFavouriteState(element, wasFavourited);
    if (wasFavourited) favouriteIdSet.add(gameId);
    else favouriteIdSet.delete(gameId);
    if (typeof showNotification === 'function') {
      showNotification('Could not update favourites — please try again', 'error');
    }
    return;
  }

  if (typeof showNotification === 'function') {
    showNotification(
      nextFavourited ? `Added ${gameName} to favourites!` : `Removed ${gameName} from favourites!`,
      'success'
    );
  }

  element.classList.remove('heart-pop');
  void element.offsetWidth;
  element.classList.add('heart-pop');
}

window.toggleFavourite = toggleFavourite;

window.setModalOpen = syncModalState;

// Close the dropdown if the user clicks outside of it
window.onclick = function(event) {
  if (!event.target.closest('.dropdown')) {
    var dropdowns = document.getElementsByClassName("dropdown-content");
    for (var i = 0; i < dropdowns.length; i++) {
      var openDropdown = dropdowns[i];
      if (openDropdown.classList.contains('show')) {
        openDropdown.classList.remove('show');
      }
    }
  }
}

function showHelp() {
  if (window.JarcadeUI?.navigateWithLoader) {
    JarcadeUI.navigateWithLoader('help.html', 'Opening Help Center…');
  } else {
    window.location.href = 'help.html';
  }
}

async function toggleLogin() {
  const isLogged = document.body.getAttribute('data-logged-in') === 'true';

  if (isLogged) {
    const confirmed = window.JarcadeUI?.showConfirm
      ? await JarcadeUI.showConfirm({
          title: 'Log out?',
          message: 'You will need to sign in again to access your favourites and saved progress.',
          confirmText: 'Log out',
          cancelText: 'Stay',
          danger: true,
        })
      : window.confirm('Log out of JARCADE?');

    if (!confirmed) return;

    if (window.JarcadeUI?.showPageLoader) JarcadeUI.showPageLoader('Signing out…');

    try {
      if (window.JarcadeAuth) {
        await JarcadeAuth.logout();
      } else {
        document.body.setAttribute('data-logged-in', 'false');
      }
    } finally {
      // Reload so the logged-out UI applies everywhere and the loader clears.
      window.location.replace('index.html');
    }
    return;
  }

  if (window.JarcadeUI?.navigateWithLoader) {
    JarcadeUI.navigateWithLoader('login.html', 'Opening login…');
  } else {
    window.location.href = 'login.html';
  }
}

window.addEventListener('load', () => {
  initCategoryAutoscroll();
  initHorizontalScrolls();
});

document.addEventListener('DOMContentLoaded', () => {
  initializeGameVotes();

  if (window.JarcadeAuth?.whenReady) {
    JarcadeAuth.whenReady().then(() => {
      syncFavouritesFromServer().catch(() => {});
      syncRecentPlaysFromServer().catch(() => {});
      if (typeof window.JarcadeSettings?.syncFromServer === 'function') {
        window.JarcadeSettings.syncFromServer().catch(() => {});
      }
    }).catch(() => {});
  } else {
    syncFavouritesFromServer().catch(() => {});
    syncRecentPlaysFromServer().catch(() => {});
  }

  const searchInput = document.querySelector('.home-search-input');
  const gameCards = Array.from(document.querySelectorAll('.game'));

  if (searchInput && gameCards.length) {
    searchInput.addEventListener('input', (event) => {
      const searchTerm = event.target.value.trim().toLowerCase();

      gameCards.forEach((card) => {
        const name = card.querySelector('.name')?.textContent.toLowerCase() || '';
        const details = card.querySelector('.game-text')?.textContent.toLowerCase() || '';
        const matches = !searchTerm || name.includes(searchTerm) || details.includes(searchTerm);

        card.style.display = matches ? '' : 'none';
      });
    });
  }

  // --- HEADER SEARCH TOGGLE (Mobile) ---
  const searchToggle = document.getElementById('headerSearchToggle');
  const searchWrap = document.getElementById('headerSearchWrap');
  if (searchToggle && searchWrap) {
    searchToggle.addEventListener('click', () => {
      searchWrap.classList.toggle('expanded');
      if (searchWrap.classList.contains('expanded')) {
        const input = searchWrap.querySelector('input');
        if (input) input.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (!searchWrap.contains(e.target) && !searchToggle.contains(e.target)) {
        searchWrap.classList.remove('expanded');
      }
    });
  }
});

const starCountCache = {};
const starMineCache = {};

function getGameStarKey(gameCard) {
  if (!gameCard) return 'game';
  if (gameCard.dataset.uploadId) return `upload-${gameCard.dataset.uploadId}`;
  if (gameCard.dataset.starKey) return gameCard.dataset.starKey;

  const overlay = gameCard.querySelector('.play-overlay');
  const playArgsRaw = overlay?.dataset?.playArgs;
  if (playArgsRaw) {
    try {
      const args = JSON.parse(playArgsRaw);
      if (Array.isArray(args) && args[0]) {
        return `jar-${slugify(args[0])}`;
      }
    } catch {
      /* fall through */
    }
  }

  const onclick = overlay?.getAttribute('onclick') || '';
  const jarMatch = onclick.match(/['"]([^'"]+\.jar)['"]/i);
  if (jarMatch?.[1]) return `jar-${slugify(jarMatch[1])}`;

  const name = gameCard.querySelector('.name')?.textContent;
  const image = gameCard.querySelector('img');
  return slugify(name || image?.alt || image?.src || 'game');
}

function formatVoteCount(count) {
  const n = Math.max(0, Number(count) || 0);
  if (n >= 1000) {
    const formatted = (n / 1000).toFixed(1).replace(/\.0$/, '');
    return `${formatted}K`;
  }
  return String(n);
}

function setVoteDisplay(counter, count, starred) {
  const countEl = counter.querySelector('.count');
  const star = counter.querySelector('i');
  const isStarred = !!starred;

  if (counter.tagName === 'BUTTON') counter.setAttribute('aria-pressed', String(isStarred));
  counter.dataset.voted = isStarred ? 'true' : 'false';
  counter.dataset.count = String(Math.max(0, Number(count) || 0));

  if (countEl) {
    countEl.innerText = formatVoteCount(count);
  }

  if (star) {
    star.classList.toggle('fa-regular', !isStarred);
    star.classList.toggle('fa-solid', isStarred);
  }
}

function createVoteCounter() {
  const counter = document.createElement('div');
  counter.className = 'card-rating';
  counter.setAttribute('onclick', 'incrementVote(this); event.stopPropagation();');
  counter.innerHTML = `
    <i class="fa-regular fa-star"></i>
    <span class="count">0</span>
  `;
  return counter;
}

function applyStarStateToAll(voteKey, count, starred) {
  starCountCache[voteKey] = Math.max(0, Number(count) || 0);
  starMineCache[voteKey] = !!starred;
  document.querySelectorAll('.card-rating').forEach((counter) => {
    if (counter.dataset.voteKey === voteKey) {
      setVoteDisplay(counter, count, starred);
    }
  });
}

async function fetchStarStats(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return { counts: {}, starred: {} };

  const fallback = {
    counts: Object.fromEntries(unique.map((id) => [id, Number(starCountCache[id]) || 0])),
    starred: Object.fromEntries(unique.map((id) => [id, !!starMineCache[id]])),
  };

  const apiBase = (window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || '').replace(/\/$/, '');
  if (!apiBase) return fallback;

  try {
    const headers = { Accept: 'application/json' };
    const token = window.JarcadeAuth?.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${apiBase}/stars?ids=${encodeURIComponent(unique.join(','))}`, { headers });
    if (!res.ok) return fallback;
    const data = await res.json();
    const counts = { ...fallback.counts };
    const starred = { ...fallback.starred };
    (Array.isArray(data.games) ? data.games : []).forEach((row) => {
      if (!row?.id) return;
      counts[row.id] = Number(row.count) || 0;
      starred[row.id] = !!row.starred;
      starCountCache[row.id] = counts[row.id];
      starMineCache[row.id] = starred[row.id];
    });
    return { counts, starred };
  } catch {
    return fallback;
  }
}

async function initializeGameVotes(scope) {
  const root = scope instanceof Element ? scope : document;
  const keys = [];

  root.querySelectorAll('.game').forEach((card) => {
    let counter = card.querySelector('.card-rating');
    if (!counter) {
      const imageWrap = card.querySelector('.game-img-div');
      if (!imageWrap) return;
      counter = createVoteCounter();
      imageWrap.appendChild(counter);
    }

    const voteKey = getGameStarKey(card);
    card.dataset.starKey = voteKey;
    counter.dataset.voteKey = voteKey;
    keys.push(voteKey);

    if (card.dataset.votesInit !== '1') {
      setVoteDisplay(counter, starCountCache[voteKey] || 0, !!starMineCache[voteKey]);
      card.dataset.votesInit = '1';
    }
  });

  applyFavouriteHearts(root);

  const stats = await fetchStarStats(keys);
  keys.forEach((key) => {
    applyStarStateToAll(key, stats.counts[key] || 0, !!stats.starred[key]);
  });
}

async function incrementVote(element) {
  const gameCard = element.closest('.game');
  const countEl = element.querySelector('.count');
  if (!gameCard || !countEl) return;

  if (!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id)) {
    if (typeof showNotification === 'function') {
      showNotification('Sign in to star games.', 'info');
    }
    window.location.href = 'login.html';
    return;
  }

  const voteKey = element.dataset.voteKey || getGameStarKey(gameCard);
  const currentlyStarred = element.dataset.voted === 'true';
  const currentCount = Number(element.dataset.count) || 0;
  const nextStarred = !currentlyStarred;
  const optimisticCount = Math.max(0, currentCount + (nextStarred ? 1 : -1));

  applyStarStateToAll(voteKey, optimisticCount, nextStarred);

  const apiBase = (window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || '').replace(/\/$/, '');
  if (!apiBase) {
    applyStarStateToAll(voteKey, currentCount, currentlyStarred);
    if (typeof showNotification === 'function') {
      showNotification('Could not update star — please try again', 'error');
    }
    return;
  }

  try {
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${window.JarcadeAuth.getToken()}`,
    };
    const res = nextStarred
      ? await fetch(`${apiBase}/stars`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ gameId: voteKey }),
        })
      : await fetch(`${apiBase}/stars/${encodeURIComponent(voteKey)}`, {
          method: 'DELETE',
          headers,
        });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || `Could not update star (${res.status}).`);
    }
    const finalCount = typeof data.count === 'number' ? data.count : optimisticCount;
    const finalStarred = typeof data.starred === 'boolean' ? data.starred : nextStarred;
    applyStarStateToAll(voteKey, finalCount, finalStarred);

    if (finalStarred) {
      element.classList.remove('star-burst');
      void element.offsetWidth;
      element.classList.add('star-burst');
      element.addEventListener('animationend', () => element.classList.remove('star-burst'), { once: true });
    }
  } catch (err) {
    applyStarStateToAll(voteKey, currentCount, currentlyStarred);
    if (typeof showNotification === 'function') {
      showNotification(err.message || 'Could not update star — please try again', 'error');
    }
  }
}

window.initializeGameVotes = initializeGameVotes;
window.incrementVote = incrementVote;
window.fetchStarStats = fetchStarStats;

function getGameVoteKey(gameCard) {
  return getGameStarKey(gameCard);
}


function initCategoryAutoscroll() {
  const container = document.querySelector('.categories-container');
  const nextBtn = document.getElementById('nextCategoryBtn');
  const prevBtn = document.getElementById('prevCategoryBtn');

  if (!container) return;

  const originalItems = Array.from(container.children);
  originalItems.forEach((item) => {
    container.appendChild(item.cloneNode(true));
  });

  let baseSpeed = 0.35;
  let fastSpeed = 4;
  let currentSpeed = baseSpeed;
  let direction = 1;
  let isHovered = false;
  let isVisible = true;
  let actualScrollLeft = container.scrollLeft;

  const visibilityObserver = new IntersectionObserver(
    (entries) => {
      isVisible = entries.some((entry) => entry.isIntersecting);
    },
    { threshold: 0.05 }
  );
  visibilityObserver.observe(container);

  container.addEventListener('mouseenter', () => { isHovered = true; });
  container.addEventListener('mouseleave', () => { isHovered = false; });
  container.addEventListener('touchstart', () => { isHovered = true; }, { passive: true });
  container.addEventListener('touchend', () => { isHovered = false; });

  if (nextBtn) {
    const startFastRight = () => { isHovered = false; currentSpeed = fastSpeed; direction = 1; };
    const stopFast = () => { currentSpeed = baseSpeed; direction = 1; };
    nextBtn.addEventListener('mouseenter', startFastRight);
    nextBtn.addEventListener('mouseleave', stopFast);
    nextBtn.addEventListener('mousedown', startFastRight);
    nextBtn.addEventListener('mouseup', stopFast);
  }

  if (prevBtn) {
    const startFastLeft = () => { isHovered = false; currentSpeed = fastSpeed; direction = -1; };
    const stopFast = () => { currentSpeed = baseSpeed; direction = 1; };
    prevBtn.addEventListener('mouseenter', startFastLeft);
    prevBtn.addEventListener('mouseleave', stopFast);
    prevBtn.addEventListener('mousedown', startFastLeft);
    prevBtn.addEventListener('mouseup', stopFast);
  }

  function animate() {
    if (!categoryScrollPaused && isVisible && (!isHovered || currentSpeed > baseSpeed)) {
      if (Math.abs(actualScrollLeft - container.scrollLeft) > 2) {
        actualScrollLeft = container.scrollLeft;
      }

      actualScrollLeft += direction * currentSpeed;
      const halfWidth = Math.floor(container.scrollWidth / 2);

      if (direction === 1 && actualScrollLeft >= halfWidth) {
        actualScrollLeft -= halfWidth;
      } else if (direction === -1 && actualScrollLeft <= 0) {
        actualScrollLeft += halfWidth;
      }

      container.scrollLeft = actualScrollLeft;
    }
    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

function initHorizontalScrolls() {
  // Handle Featured Hits specifically because it has dots
  const featuredTrack = document.querySelector('.featured-track-container');
  if (featuredTrack) {
    setupScrollContainer(featuredTrack, document.getElementById('nextFeaturedBtn'), document.getElementById('prevFeaturedBtn'), document.querySelectorAll('.p-dot'));
  }

  // Handle Adventure and Action
  const wrappers = document.querySelectorAll('.scroll-wrapper');
  wrappers.forEach(wrapper => {
    // If it's the featured hits wrapper, we already handled it above or it doesn't have the standard structure
    // actually let's just make it generic for all
    const track = wrapper.querySelector('.scroll, .featured-track-container');
    const nextBtn = wrapper.querySelector('.nav-btn.next');
    const prevBtn = wrapper.querySelector('.nav-btn.prev');
    const dots = wrapper.querySelectorAll('.p-dot'); // Might be empty for regular sections

    if (track && nextBtn && prevBtn) {
      setupScrollContainer(track, nextBtn, prevBtn, dots);
    }
  });
}



function setupScrollContainer(track, nextBtn, prevBtn, dots) {
  let scrollRaf = null;
  let speed = 0;
  let direction = 0;

  function scrollStep() {
    speed = Math.min(speed + 0.4, 8);
    track.scrollLeft += direction * speed;
    if (dots.length) updateDots(track, dots);
    scrollRaf = requestAnimationFrame(scrollStep);
  }

  function startScroll(dir) {
    direction = dir;
    speed = 1;
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(scrollStep);
  }

  function stopScroll() {
    direction = 0;
    speed = 0;
    if (scrollRaf) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = null;
    }
  }

  nextBtn.addEventListener('mousedown', () => startScroll(1));
  prevBtn.addEventListener('mousedown', () => startScroll(-1));
  nextBtn.addEventListener('touchstart', (e) => { e.preventDefault(); startScroll(1); });
  prevBtn.addEventListener('touchstart', (e) => { e.preventDefault(); startScroll(-1); });

  ['mouseup', 'mouseleave', 'touchend', 'touchcancel'].forEach(ev => {
    nextBtn.addEventListener(ev, stopScroll);
    prevBtn.addEventListener(ev, stopScroll);
  });

  if (dots.length) {
    dots.forEach((dot, index) => {
      dot.addEventListener('click', () => {
        const pageWidth = track.clientWidth;
        track.scrollTo({ left: index * pageWidth, behavior: 'smooth' });
      });
    });
    track.addEventListener('scroll', () => updateDots(track, dots));
  }
}

function updateDots(track, dots) {
  if (!dots.length) return;
  const pageWidth = track.clientWidth || 1;
  const activeDot = Math.round(track.scrollLeft / pageWidth);
  dots.forEach((dot, i) => dot.classList.toggle('active', i === activeDot));
}

// =============================================
// MODAL CONTROLLERS & METADATA REGISTRY
// =============================================

const GAME_REGISTRY = {
  'god-of-war-betrayal': {
    company: 'Sony Pictures / Gameloft',
    lang: 'English, French, German, Spanish, Italian',
    touch: false,
    desc: 'Lead Kratos through epic mythological battles in this classic 2D side-scrolling action adventure. Wield the Blades of Athena, perform brutal combos, and solve ancient puzzles as you uncover a dark conspiracy in Greece before Norse times.'
  },
  'gangstar-rio': {
    company: 'Gameloft',
    lang: 'English, Portuguese, Spanish',
    touch: true,
    desc: 'Explore the vibrant city of Rio de Janeiro in this open-world crime adventure. Rule the streets, steal exotic cars, complete action-packed missions, and seek revenge against those who tried to assassinate you.'
  },
  'batman-the-dark-knight': {
    company: 'Gameloft',
    lang: 'English, French, German, Spanish',
    touch: false,
    desc: 'Become Gotham\'s Caped Crusader in the official J2ME game of The Dark Knight. Fight the Joker\'s henchmen, use stealth tactics, employ high-tech gadgets, and explore Gotham City across immersive side-scrolling levels.'
  },
  'plants-vs-zombies': {
    company: 'PopCap Games / EA',
    lang: 'English, Chinese',
    touch: true,
    desc: 'Get ready to soil your plants! Defend your lawn from a mob of fun-loving zombies in this acclaimed tower defence classic. Strategically place peashooters, wall-nuts, and cherry bombs to keep your brains safe from 26 types of zombies.'
  },
  'bounce-tales': {
    company: 'Nokia',
    lang: 'English, Finnish, German',
    touch: false,
    desc: 'Guide the legendary red bouncing ball, Bounce, through a colorful, vibrant dreamworld. Solve physics-based puzzles, defeat the evil Hypnotoid, and restore color and joy to the land in this nostalgic mobile platformer.'
  },
  'diamond-rush': {
    company: 'Gameloft',
    lang: 'English, Russian, French, German',
    touch: false,
    desc: 'Solve devious puzzles and collect shiny diamonds in ancient temples and dangerous ruins. Dodge falling boulders, escape deadly traps, and discover hidden passages in the jungles of Angkor Wat, Bavaria, and Siberia.'
  },
  'call-of-duty-2': {
    company: 'MForma / Activision',
    lang: 'English, French, German',
    touch: false,
    desc: 'Experience the intense, cinematic drama of World War II on your mobile device. Fight alongside your squad through historical missions, take cover from gunfire, and utilize authentic military weaponry to complete tactical objectives.'
  },
  'the-sims-3': {
    company: 'EA Mobile',
    lang: 'English, Spanish, French, German, Italian',
    touch: true,
    desc: 'Live your virtual life to the fullest in the palm of your hand. Customize your Sims, build their dream homes, pursue exciting careers, make friends, and guide their actions through life\'s ups and downs in this classic simulator.'
  },
  'asphalt-6-adrenaline': {
    company: 'Gameloft',
    lang: 'English, French, Italian, German, Spanish',
    touch: true,
    desc: 'Ignite your engine and feel the rush of Asphalt 6! Gather an elite garage of dream cars and bikes, challenge friends in high-speed races, and drift around exotic street circuits using nitrous boosts.'
  },
  'thor-the-dark-world': {
    company: 'Gameloft',
    lang: 'English, French, Spanish',
    touch: true,
    desc: 'Wield the mighty hammer Mjolnir as Thor, the God of Thunder, in this official action game. Save the Nine Realms from the Dark Elves led by Malekith, summon mighty allies, and battle through action-packed levels.'
  },
  'scarlottis-mafia-war': {
    company: 'Gameloft',
    lang: 'English',
    touch: false,
    desc: 'Enter the gritty underworld of 1930s America. Climb the ranks of the Scarlotti crime family, pull off daring bank heists, engage in intense drive-by shootouts, and defend your territory from rival mob factions.'
  },
  'assassins-creed': {
    company: 'Gameloft',
    lang: 'English',
    touch: true,
    desc: 'Relive the Crusades as Altaïr ibn-La\'Ahad. Master parkour, stealth kills, and sword combat across Acre, Damascus, and Jerusalem in this mobile classic.'
  },
  'assassins-creed-brotherhood': {
    company: 'Gameloft',
    lang: 'English, French, Spanish, Italian',
    touch: true,
    desc: 'Step into the hood of Ezio Auditore and master parkour, stealth, and combat across Renaissance Italy. Eliminate Templar targets, explore open districts, and rebuild the Assassin Brotherhood in this mobile classic.'
  },
  'doodle-jump': {
    company: 'Lima Sky',
    lang: 'English',
    touch: false,
    desc: 'Jump as high as you can in this incredibly addictive arcade classic! Tilt your device to guide the Doodler up from platform to platform, blast monsters with nose balls, and grab jetpacks for a massive speed boost.'
  }
};

let currentPendingGame = null;

function openUploadedGame(meta) {
  const hints = {
    canvasSize: meta.canvasSize,
    jar: meta.fileName || meta.jarName,
  };
  const desktop = window.JarcadeDisplayProfiles?.resolve({ ...hints, platform: 'desktop' });
  const mobile = window.JarcadeDisplayProfiles?.resolve({ ...hints, platform: 'mobile' });
  const canvasSize = desktop?.canvasSize || meta.canvasSize || 'size-no';
  const mobileCanvasSize = mobile?.canvasSize || canvasSize;
  const explicitDevices = normalizeSupportedDevices(meta.devices);
  const devices = explicitDevices.length ? explicitDevices : normalizeSupportedDevices(meta.platform);
  const supportedDevices = devices.length ? devices : ['mobile', 'desktop'];

  currentPendingGame = {
    jar: meta.jarName,
    fileName: meta.fileName || '',
    className: '',
    canvasSize,
    mobileJar: supportedDevices.includes('mobile') ? meta.jarName : null,
    mobileClassName: supportedDevices.includes('mobile') ? '' : null,
    mobileCanvasSize: supportedDevices.includes('mobile') ? mobileCanvasSize : null,
    localJar: true,
    uploadId: meta.uploadId || '',
    title: meta.name || 'Uploaded game',
    desc: meta.description || 'A community-uploaded J2ME game.',
    img: meta.thumbnail || 'images/logo.webp',
    platform: 'desktop',
    devices: supportedDevices,
    touch: typeof meta.touch === 'boolean' ? meta.touch : null,
    controls: Array.isArray(meta.controls) ? meta.controls.slice() : [],
    category: meta.category || 'Arcade',
  };

  if (supportedDevices.length >= 2) {
    selectPlatform(preferredPlayPlatform(supportedDevices));
    return;
  }

  const modal = document.getElementById('choiceModal');
  if (modal) {
    modal.classList.add('show');
    syncPlatformCards(modal, supportedDevices);
    syncModalState();
    return;
  }

  playGame(meta.jarName, '', currentPendingGame.canvasSize, 'desktop');
}

window.openUploadedGame = openUploadedGame;

const JAR_ALIASES = {
  'gangstar_rio_320x240.jar': 'gangstar_rio_city_touch_480x800.jar',
  'asphalt6.jar': 'asphalt_6_adrenalin_480x800_260848.jar',
  'asphalt_6.jar': 'asphalt_6_adrenalin_480x800_260848.jar',
  'thor_the_dark_world_320x240_253099.jar': 'thor_the_dark_world_480x800_touch_192928.jar',
  'bouncetales.jar': 'BounceTales.jar',
  'bouncetales_both.jar': 'BounceTales.jar',
  'lego_batman_the_mob_261440.jar': 'lego_batman_the_mob_480x800_261440.jar',
};

function resolveCatalogGame(jar, mobileJar) {
  return findPublishedGame(jar)
    || findPublishedGame(mobileJar)
    || findPublishedGame(JAR_ALIASES[String(jar || '').toLowerCase()])
    || findPublishedGame(JAR_ALIASES[String(mobileJar || '').toLowerCase()])
    || null;
}

function openChoiceModal(jar, className, canvasSize, mobileJar = null, mobileClassName = null, mobileCanvasSize = null) {
  if (isCatalogJarHidden(jar) || isCatalogJarHidden(mobileJar)) {
    if (typeof showNotification === 'function') showNotification('This game is currently unavailable.', 'info');
    return;
  }
  const catalog = resolveCatalogGame(jar, mobileJar);
  if (catalog) {
    jar = catalog.jar;
    className = catalog.className || className;
    canvasSize = catalog.canvasSize || canvasSize;
    const both = (catalog.devices || []).includes('mobile');
    mobileJar = both ? catalog.jar : null;
    mobileClassName = both ? (catalog.className || className) : null;
    mobileCanvasSize = both ? (catalog.canvasSize || canvasSize) : null;
  }

  if (window.JarcadeJars.isLoaded() && !window.JarcadeJars.canPlay(jar, className, canvasSize, mobileJar, mobileClassName, mobileCanvasSize) && !catalog) {
    if (typeof showNotification === 'function') {
      showNotification('This game is not available yet.', 'info');
    }
    return;
  }

  currentPendingGame = {
    jar,
    className,
    canvasSize,
    mobileJar,
    mobileClassName,
    mobileCanvasSize,
    title: catalog?.name || 'Awesome Game',
    desc: catalog?.desc || 'Get ready to play this classic game!',
    img: catalog?.thumb || 'images/logo.webp',
    modalArt: window.JarcadeGameArt?.get(catalog, 'modal'),
    platform: 'desktop',
    devices: catalog?.devices ? catalog.devices.slice() : null,
    touch: typeof catalog?.touch === 'boolean' ? catalog.touch : null,
    controls: Array.isArray(catalog?.controls) ? catalog.controls.slice() : [],
    publisher: catalog?.publisher || '',
    languages: catalog?.languages || '',
    category: catalog?.category || '',
  };

  const e = typeof event !== 'undefined' ? event : null;
  const trigger = e?.currentTarget || e?.target;
  const gameCard = trigger?.closest?.('.game, .game-card');

  if (gameCard) {
    const titleEl = gameCard.querySelector('.name');
    const imgEl = gameCard.querySelector('img');
    const textEl = gameCard.querySelector('.game-text');

    if (!catalog && titleEl) currentPendingGame.title = titleEl.innerText.trim();
    if (imgEl?.src && (!catalog || !catalog.thumb)) currentPendingGame.img = imgEl.src;
    if (catalog?.thumb) currentPendingGame.img = catalog.thumb;

    const categoryKey = gameCard.dataset.category || currentPendingGame.category || '';
    if (categoryKey) {
      currentPendingGame.category = categoryKey
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }

    if (!catalog && textEl) {
      const nameEl = textEl.querySelector('.name');
      const starEl = textEl.querySelector('.star');
      let desc = textEl.textContent || '';
      if (nameEl) desc = desc.replace(nameEl.textContent, '');
      if (starEl) desc = desc.replace(starEl.textContent, '');
      currentPendingGame.desc = desc.trim() || currentPendingGame.desc;
    }
  }

  const devices = availablePlayPlatforms(currentPendingGame);
  if (!devices.length) {
    window.showNotification?.('This game is not available yet.', 'info');
    return;
  }

  if (devices.length >= 2) {
    selectPlatform(preferredPlayPlatform(devices));
    return;
  }

  const modal = document.getElementById('choiceModal');
  if (modal) {
    modal.classList.add('show');
    syncPlatformCards(modal, devices);
    syncModalState();
    return;
  }

  selectPlatform(devices[0] || 'desktop');
}

function availablePlayPlatforms(game) {
  const devices = game.devices || ['mobile', 'desktop'];
  return devices.filter((platform) => game.localJar || window.JarcadeJars.platformAvailable(platform, game));
}

function applyCompactIconTheme(image, theme) {
  const frame = image.parentElement;
  if (!frame?.matches('.choice-art-frame, .info-game-img-wrap')) return;
  if (theme) frame.dataset.compactIcon = theme;
  else delete frame.dataset.compactIcon;
}

function syncPlatformCards(modal, devices) {
  const desktopOnly = devices.length === 1 && devices[0] === 'desktop';
  const requiresDesktop = desktopOnly && isMobilePlayDevice();
  const title = modal.querySelector('#choice-title');
  const description = modal.querySelector('#choice-description');
  const options = modal.querySelector('.platform-options');
  const artwork = modal.querySelector('#choiceArt');
  const frame = modal.querySelector('#choiceArtFrame');
  if (artwork && frame) {
    const art = currentPendingGame?.modalArt;
    frame.hidden = !art?.src;
    applyCompactIconTheme(artwork, art?.theme);
    artwork.onerror = () => { frame.hidden = true; };
    if (art?.src) artwork.src = art.src;
    else artwork.removeAttribute('src');
  }

  if (title) title.textContent = desktopOnly ? 'Desktop only' : 'Choose how to play';
  if (description) {
    description.hidden = !desktopOnly;
    description.textContent = desktopOnly
      ? (requiresDesktop
        ? 'This game requires desktop controls. Open Jarcade on a computer to play.'
        : 'This game uses desktop controls.')
      : '';
  }
  if (options) options.hidden = requiresDesktop;

  modal.querySelectorAll('.platform-card').forEach((card) => {
    const platform = card.dataset.platform
      || (card.textContent.toLowerCase().includes('mobile') ? 'mobile' : 'desktop');
    const available = !requiresDesktop && devices.includes(platform);
    card.classList.toggle('is-unavailable', !available);
    card.setAttribute('aria-disabled', String(!available));
    card.hidden = !available;
  });
}

function closeChoiceModal() {
  const modal = document.getElementById('choiceModal');
  if (modal) modal.classList.remove('show');
  syncModalState();
}

function closeInfoModal() {
  const modal = document.getElementById('infoModal');
  if (modal) modal.classList.remove('show');
  syncModalState();
}

function startActualGame() {
  if (!currentPendingGame) return;
  if (!currentPendingGame.platform) currentPendingGame.platform = 'desktop';
  const useMobileVersion = currentPendingGame.platform === 'mobile' && currentPendingGame.mobileJar;
  const selectedJar = useMobileVersion ? currentPendingGame.mobileJar : currentPendingGame.jar;
  const selectedClassName = useMobileVersion ? (currentPendingGame.mobileClassName || currentPendingGame.className) : currentPendingGame.className;
  const selectedCanvasSize = useMobileVersion ? (currentPendingGame.mobileCanvasSize || currentPendingGame.canvasSize) : currentPendingGame.canvasSize;

  if (!currentPendingGame.localJar && window.JarcadeJars.isLoaded() && !window.JarcadeJars.has(selectedJar)) {
    if (typeof showNotification === 'function') {
      showNotification('This game version is not available yet.', 'info');
    }
    return;
  }

  try {
    if (!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id)) {
      /* guests do not persist play history */
    } else {
      const entry = {
        gameId: currentPendingGame.uploadId || currentPendingGame.title || selectedJar,
        name: currentPendingGame.title || selectedJar,
        img: currentPendingGame.img || '',
        jar: selectedJar,
        className: selectedClassName,
        canvasSize: selectedCanvasSize,
        play: currentPendingGame.localJar && currentPendingGame.uploadId
          ? `JarcadeUploads.play('${currentPendingGame.uploadId}')`
          : `openChoiceModal('${selectedJar}', '${selectedClassName}', '${selectedCanvasSize}')`,
      };
      window.JarcadeAuth.addRecentPlay(entry).then(() => {
        if (typeof window.syncRecentPlaysFromServer === 'function') {
          return window.syncRecentPlaysFromServer();
        }
      }).catch(() => {});
    }
  } catch {
    /* ignore history errors */
  }

  playGame(selectedJar, selectedClassName, selectedCanvasSize, currentPendingGame.platform);
  closeInfoModal();
}

function selectPlatform(platform) {
  if (!currentPendingGame) return;
  if (platform === 'desktop' && isMobilePlayDevice() && !availablePlayPlatforms(currentPendingGame).includes('mobile')) {
    return;
  }
  if (currentPendingGame.devices && !currentPendingGame.devices.includes(platform)) {
    if (typeof showNotification === 'function') {
      showNotification('This version is not available yet.', 'info');
    }
    return;
  }
  if (!currentPendingGame.localJar && window.JarcadeJars.isLoaded() && !window.JarcadeJars.platformAvailable(platform, currentPendingGame)) {
    if (typeof showNotification === 'function') {
      showNotification('This version is not available yet.', 'info');
    }
    return;
  }
  currentPendingGame.platform = platform;

  const key = slugify(currentPendingGame.title);
  const registryEntry = GAME_REGISTRY[key];
  const desc = registryEntry ? registryEntry.desc : (currentPendingGame.desc || 'Enjoy this classic retro mobile game right in your browser — no downloads, no installs required!');
  const company = registryEntry ? registryEntry.company : 'JARCADE / Emulator';
  const lang = registryEntry ? registryEntry.lang : 'English';
  const touchSupported = typeof currentPendingGame.touch === 'boolean'
    ? currentPendingGame.touch
    : (registryEntry ? registryEntry.touch : true);

  // --- Populate hero and thumbnail ---
  const titleEl = document.getElementById('infoTitle');
  const heroImgEl = document.getElementById('infoHeroImg');
  const thumbEl = document.getElementById('infoThumb');
  const textEl = document.getElementById('infoText');

  if (titleEl) titleEl.innerText = currentPendingGame.title;
  const fallbackImage = currentPendingGame.img;
  const modalArtwork = currentPendingGame.modalArt;
  for (const image of [heroImgEl, thumbEl]) {
    if (!image) continue;
    image.classList.toggle('has-modal-art', !!modalArtwork);
    applyCompactIconTheme(image, modalArtwork?.theme);
    image.onerror = modalArtwork ? () => {
      image.onerror = null;
      image.classList.remove('has-modal-art');
      applyCompactIconTheme(image);
      if (image.getAttribute('src') !== fallbackImage) image.src = fallbackImage;
    } : null;
    image.src = modalArtwork?.src || fallbackImage;
  }
  if (textEl) textEl.innerText = desc;

  // --- Genre & platform pills ---
  const isDesktop = platform === 'desktop';

  const genreBadge = document.getElementById('infoGenreBadge');
  if (genreBadge) genreBadge.textContent = currentPendingGame.category || 'ARCADE';

  const versionBadge = document.getElementById('infoVersionBadge');
  if (versionBadge) versionBadge.textContent = isDesktop ? 'DESKTOP' : 'MOBILE';

  // --- SYS_REQS rows ---
  const platLabel = document.getElementById('infoPlatformLabel');
  if (platLabel) {
    const devices = currentPendingGame.devices || [];
    if (devices.length === 1) {
      platLabel.innerText = devices[0] === 'desktop' ? 'Desktop Only' : 'Mobile Only';
    } else {
      platLabel.innerText = isDesktop ? 'Desktop' : 'Mobile';
    }
  }

  const langLabel = document.getElementById('infoLangLabel');
  if (langLabel) langLabel.innerText = lang;

  const companyLabel = document.getElementById('infoCompanyLabel');
  if (companyLabel) companyLabel.innerText = company;

  const touchVal = document.getElementById('infoTouchVal');
  const touchIcon = document.getElementById('infoTouchIcon');
  const touchLabel = document.getElementById('infoTouchLabel');

  if (touchVal) {
    touchVal.className = `info-sysreqs-val info-touch-val ${touchSupported ? 'touch-yes' : 'touch-no'}`;
  }
  if (touchIcon) {
    touchIcon.className = touchSupported ? 'fa-solid fa-hand-pointer' : 'fa-solid fa-keyboard';
  }
  if (touchLabel) {
    touchLabel.innerText = touchSupported ? 'Yes' : 'No (KB/M Req.)';
  }

  // --- Controls key grid ---
  const grid = document.getElementById('infoKeyGrid');
  if (grid) {
    grid.innerHTML = '';

    let keys = [];
    if (isDesktop) {
      keys = [
        { chip: '↑ ↓ ← →', desc: 'Move / Navigate' },
        { chip: 'Enter / OK', desc: 'Confirm / Select' },
        { chip: 'Backspace', desc: 'Go back / Cancel' },
        { chip: '1 – 9', desc: 'Numeric keypad input' },
        { chip: '0 / * / #', desc: 'Special keys' },
        { chip: 'L key', desc: 'Left soft key (menu)' },
        { chip: 'R key', desc: 'Right soft key (back)' },
        { chip: 'Mouse', desc: 'Tap & Swipe (touch games)' },
      ];
      const controlsTitle = document.getElementById('infoControlsTitle');
      if (controlsTitle) controlsTitle.innerText = 'INPUT_MATRIX // DESKTOP';
      const controlsNote = document.getElementById('infoControlsNote');
      if (controlsNote) {
        controlsNote.innerHTML = '💡 <strong>Soft Keys:</strong> The floating L and R buttons on the screen act as soft keys. Drag them to any position. On touch-screen games, click/swipe directly on the canvas.';
      }
    } else {
      keys = [
        { chip: 'D-pad', desc: 'Move / Navigate' },
        { chip: 'OK button', desc: 'Confirm / Select' },
        { chip: 'L button', desc: 'Left soft key' },
        { chip: 'R button', desc: 'Right soft key' },
        { chip: 'Drag L / R', desc: 'Reposition soft keys' },
        { chip: 'Tap screen', desc: 'Interact with touch games' },
      ];
      const controlsTitle = document.getElementById('infoControlsTitle');
      if (controlsTitle) controlsTitle.innerText = 'INPUT_MATRIX // MOBILE';
      const controlsNote = document.getElementById('infoControlsNote');
      if (controlsNote) {
        controlsNote.innerHTML = '📱 <strong>Soft Keys:</strong> Long-press and drag the L and R buttons to position them anywhere. On touch-screen games, tap/swipe directly on the game canvas.';
      }
    }

    keys.forEach(({ chip, desc }) => {
      const item = document.createElement('div');
      item.className = 'info-key-item';
      item.innerHTML = `<span class="info-key-desc">${desc}</span><span class="info-key-chip">${chip}</span>`;
      grid.appendChild(item);
    });
  }

  closeChoiceModal();
  const infoModal = document.getElementById('infoModal');
  if (infoModal) {
    infoModal.classList.add('show');
    syncModalState();
  }
}

// Global window event listeners to handle dismiss click on backdrops
window.addEventListener('click', (e) => {
  const choiceModal = document.getElementById('choiceModal');
  if (e.target === choiceModal) {
    closeChoiceModal();
  }
  const infoModal = document.getElementById('infoModal');
  if (e.target === infoModal) {
    closeInfoModal();
  }
});
