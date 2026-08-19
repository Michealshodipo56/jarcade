/**
 * JARCADE — Favourites page
 */
(function () {
  'use strict';

  function escapeAttr(value) {
    return String(value)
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

  function jarsFromPlayArgs(args) {
    if (!Array.isArray(args)) return [];
    return args.filter((part) => typeof part === 'string' && part.endsWith('.jar'));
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

  function renderEmptyState(container) {
    container.innerHTML = `
      <div class="favourites-empty reveal-up">
        <div class="favourites-empty-ghost" aria-hidden="true">
          <i class="fa-solid fa-heart"></i>
        </div>
        <p>No favourites yet</p>
        <span>Heart games from the <a href="dashboard.html">home page</a> or <a href="games.html">games catalog</a> to collect them here.</span>
      </div>`;
    if (window.JarcadeAnimations) window.JarcadeAnimations.refresh(container);
  }

  function renderFavouriteCard(game) {
    const name = escapeAttr(game.name);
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
      <div class="game${playable ? '' : ' is-unavailable'}" data-game-name="${name}" data-user-id="${escapeAttr(game.userId || 'jarcade')}">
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
            <i class="fa-solid fa-heart favourite-icon active" aria-label="Remove from favourites"></i>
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

  function renderFavourites() {
    const favList = document.getElementById('favourite-list');
    if (!favList) return;

    const favourites = typeof getFavourites === 'function' ? getFavourites() : [];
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
        const gameCard = heart.closest('.game');
        const name = gameCard?.dataset.gameName || gameCard?.querySelector('.name')?.textContent;
        if (name) removeFromFavs(name, gameCard, heart);
      });
    });

    if (typeof initializeGameVotes === 'function') initializeGameVotes(favList);
    if (window.JarcadeAnimations) window.JarcadeAnimations.refresh(favList);
  }

  function removeFromFavs(name, gameCard, heart) {
    const remove = async () => {
      try {
        if (window.JarcadeAuth?.getToken()) {
          await JarcadeAuth.removeFavourite(name);
          const favourites = await JarcadeAuth.fetchFavourites();
          saveFavourites(favourites);
        } else {
          const favourites = getFavourites().filter((f) => f.name !== name);
          saveFavourites(favourites);
        }
      } catch (err) {
        showNotification(err.message || 'Could not remove favourite.', 'error');
        return;
      }

      setFavouriteState(heart, false);
      gameCard.classList.add('is-removing');

      setTimeout(() => {
        renderFavourites();
      }, 300);

      showNotification(`Removed ${name} from favourites!`, 'success');
    };
    remove();
  }

  function init() {
    const loadFavourites = () => {
      if (window.JarcadeAuth?.whenReady) {
        JarcadeAuth.whenReady()
          .then(() => syncFavouritesFromServer().then(renderFavourites))
          .catch(renderFavourites);
      } else {
        syncFavouritesFromServer().then(renderFavourites).catch(renderFavourites);
      }
    };

    loadFavourites();

    const renderWhenJarsReady = () => renderFavourites();
    if (window.JarcadeJars?.load) {
      if (window.JarcadeJars.isLoaded()) {
        renderWhenJarsReady();
      } else {
        document.addEventListener('jarcade:jars-ready', renderWhenJarsReady, { once: true });
      }
      window.JarcadeJars.load();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
