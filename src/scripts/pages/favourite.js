/**
 * JARCADE — Favourites page (API-backed, account sync)
 */
(function () {
  'use strict';

  function escapeAttr(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;');
  }

  function parsePlayArgs(game) {
    if (Array.isArray(game.playArgs) && game.playArgs.length) return game.playArgs;
    if (typeof game.playArgs === 'string' && game.playArgs) {
      try {
        const parsed = JSON.parse(game.playArgs);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch {
        /* ignore */
      }
    }
    return null;
  }

  function isGamePlayable(game) {
    const playArgs = parsePlayArgs(game);
    if (playArgs) {
      if (!window.JarcadeJars?.isLoaded?.()) return true;
      return window.JarcadeJars.canPlay(...playArgs);
    }
    const onclick = game.onclick || '';
    if (!onclick || !window.JarcadeJars?.isLoaded?.()) return true;
    const jars = (onclick.match(/[\w.-]+\.jar/gi) || []);
    if (!jars.length) return true;
    return jars.some((jar) => window.JarcadeJars.has(jar));
  }

  function renderSignedOutState(container) {
    container.innerHTML = `
      <div class="favourites-empty reveal-up">
        <div class="favourites-empty-ghost" aria-hidden="true">
          <i class="fa-solid fa-heart"></i>
        </div>
        <p>Sign in to see your favourites</p>
        <span>Sign in to see your favourites across all devices. <a href="login.html">Sign in</a></span>
      </div>`;
    if (window.JarcadeAnimations) window.JarcadeAnimations.refresh(container);
  }

  function renderLoadingState(container) {
    container.innerHTML = `
      <div class="favourites-empty reveal-up">
        <div class="favourites-empty-ghost" aria-hidden="true">
          <i class="fa-solid fa-spinner fa-spin"></i>
        </div>
        <p>Loading favourites…</p>
      </div>`;
  }

  function renderEmptyState(container) {
    container.innerHTML = `
      <div class="favourites-empty reveal-up">
        <div class="favourites-empty-ghost" aria-hidden="true">
          <i class="fa-solid fa-heart"></i>
        </div>
        <p>No favourites yet — heart a game to save it here</p>
        <span>Heart games from the <a href="dashboard.html">home page</a> or <a href="games.html">games catalog</a> to collect them here.</span>
      </div>`;
    if (window.JarcadeAnimations) window.JarcadeAnimations.refresh(container);
  }

  function renderFavouriteCard(game) {
    const name = escapeAttr(game.name);
    const gameId = escapeAttr(game.gameId || '');
    const img = escapeAttr(window.JarcadeStorage?.thumbSrc?.(game) || game.img || 'images/placeholder.webp');
    const playArgs = parsePlayArgs(game);
    const playable = isGamePlayable(game);
    const onclick = game.onclick || '';

    let playMarkup = '';
    if (playArgs) {
      const playArgsJson = JSON.stringify(playArgs).replace(/"/g, '&quot;');
      playMarkup = `<div class="play-overlay${playable ? '' : ' is-unavailable'}" data-play-args="${playArgsJson}" title="${playable ? 'Play' : 'Not available yet'}"><i class="fa-solid fa-gamepad"></i></div>`;
    } else if (onclick) {
      playMarkup = `<div class="play-overlay${playable ? '' : ' is-unavailable'}" onclick="${escapeAttr(onclick)}" title="${playable ? 'Play' : 'Not available yet'}"><i class="fa-solid fa-gamepad"></i></div>`;
    } else {
      playMarkup = `<div class="play-overlay is-unavailable" title="Not available yet"><i class="fa-solid fa-gamepad"></i></div>`;
    }

    return `
      <div class="game${playable ? '' : ' is-unavailable'}" data-game-name="${name}" data-star-key="${gameId}" data-user-id="${escapeAttr(game.userId || 'jarcade')}">
        <div class="game-img-div">
          <img loading="lazy" src="${img}" alt="${name}" onerror="window.JarcadeStorage?.onThumbError(this, '${name}')">
          ${playMarkup}
        </div>
        <div class="game-text">
          <div class="name">${name}</div>
          <div class="star">
            ${window.JarcadeSocial?.metaActionsHTML?.({ userId: game.userId || 'jarcade' }) || `
            <div class="card-meta-actions">
              <a class="card-meta-btn card-uploader" href="profile.html?user=jarcade" title="Uploader profile" aria-label="Uploader profile"><i class="fa-solid fa-user"></i></a>
              <button type="button" class="card-meta-btn card-report" title="Report this game" aria-label="Report this game"><i class="fa-solid fa-flag"></i></button>
            </div>`}
            <i class="fa-solid fa-heart favourite-icon active" data-game-id="${gameId}" aria-label="Remove from favourites"></i>
          </div>
        </div>
      </div>`;
  }

  function bindPlayOverlays(root) {
    if (!root || root.dataset.playBound === 'true') return;
    root.dataset.playBound = 'true';
    root.addEventListener('click', (event) => {
      const overlay = event.target.closest('.play-overlay[data-play-args]');
      if (!overlay || overlay.classList.contains('is-unavailable')) return;
      event.preventDefault();
      event.stopPropagation();
      let args = [];
      try {
        args = JSON.parse(overlay.dataset.playArgs || '[]');
      } catch {
        return;
      }
      if (typeof window.requestPlayGame === 'function') {
        window.requestPlayGame(...args);
      }
    });
  }

  function updateCount(count) {
    const el = document.getElementById('favouritesCount');
    if (!el) return;
    el.textContent = count === 1 ? '1 game saved' : `${count} games saved`;
    el.hidden = count === 0;
  }

  function renderFavourites(list) {
    const favList = document.getElementById('favourite-list');
    if (!favList) return;

    const favourites = Array.isArray(list) ? list : (typeof getFavourites === 'function' ? getFavourites() : []);
    updateCount(favourites.length);

    if (favourites.length === 0) {
      renderEmptyState(favList);
      return;
    }

    favList.innerHTML = favourites.map(renderFavouriteCard).join('');
    bindPlayOverlays(favList);

    favList.querySelectorAll('.favourite-icon').forEach((heart) => {
      heart.addEventListener('click', (event) => {
        event.stopPropagation();
        if (typeof toggleFavourite === 'function') {
          toggleFavourite(heart).then(() => {
            const remaining = typeof getFavourites === 'function' ? getFavourites() : [];
            renderFavourites(remaining);
          });
        }
      });
    });

    if (typeof initializeGameVotes === 'function') initializeGameVotes(favList);
    if (window.JarcadeAnimations) window.JarcadeAnimations.refresh(favList);
  }

  async function boot() {
    const favList = document.getElementById('favourite-list');
    if (!favList) return;

    if (window.JarcadeAuth?.whenReady) {
      await window.JarcadeAuth.whenReady().catch(() => {});
    }

    if (!(window.JarcadeAuth?.getToken?.() && window.JarcadeAuth?.getUser?.()?.id)) {
      updateCount(0);
      renderSignedOutState(favList);
      return;
    }

    renderLoadingState(favList);
    try {
      const games = typeof syncFavouritesFromServer === 'function'
        ? await syncFavouritesFromServer()
        : await window.JarcadeAuth.fetchFavourites();
      renderFavourites(games);
    } catch {
      renderEmptyState(favList);
      if (typeof showNotification === 'function') {
        showNotification('Could not load favourites — please try again', 'error');
      }
    }

    if (window.JarcadeJars?.load) {
      const rerender = () => renderFavourites(typeof getFavourites === 'function' ? getFavourites() : []);
      if (window.JarcadeJars.isLoaded()) rerender();
      else document.addEventListener('jarcade:jars-ready', rerender, { once: true });
      window.JarcadeJars.load();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
