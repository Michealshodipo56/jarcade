/* Game cards share the original launcher, ratings, favourites and reporting. */
(() => {
  'use strict';

  function catalogArgs(game) {
    const standard = [game.jar, game.className, game.canvasSize];
    return game.devices?.includes('mobile') ? [...standard, ...standard] : standard;
  }

  function storedLaunch(game) {
    const action = String(game?.play || game?.onclick || '');
    const uploadId = game?.uploadId || action.match(/^JarcadeUploads(?:\?\.)?\.play\(['"]([\w-]+)['"]\)/)?.[1];
    if (uploadId) return { uploadId };

    let args = game?.playArgs;
    if (typeof args === 'string') {
      try { args = JSON.parse(args); } catch { args = null; }
    }
    if (!Array.isArray(args) || !args.length) {
      const legacy = action.match(/^(?:openChoiceModal|requestPlayGame|playGame)\(([^)]+)\)/);
      args = legacy ? Array.from(legacy[1].matchAll(/['"]([^'"]*)['"]/g), (arg) => arg[1]) : null;
    }
    if ((!args || !args.length) && game?.jar) args = [game.jar, game.className, game.canvasSize];
    const published = window.JarcadePublished?.find(game?.jar || args?.[0]);
    if (published) return { playArgs: catalogArgs(published), published };
    return typeof args?.[0] === 'string' && /^[^/\\]+\.jar$/i.test(args[0])
      ? { playArgs: args.slice(0, 6) }
      : {};
  }

  async function launch(game, button) {
    if (button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    try {
      if (game.uploadId) await window.JarcadeUploads.play(game.uploadId);
      else await window.requestPlayGame(...game.playArgs);
    } catch {
      window.showNotification?.('Could not open this game. Try again.', 'error');
    } finally {
      button.removeAttribute('aria-busy');
    }
  }

  function create(game, options = {}) {
    const card = document.getElementById('arc-game-card').content.firstElementChild.cloneNode(true);
    const play = card.querySelector('.play-overlay');
    const image = play.querySelector('img');
    const thumb = window.JarcadeStorage.thumbSrc(game);
    const custom = !game.archived && window.JarcadeGameArt?.get(game, 'card');
    const art = custom || options.artwork;
    card.dataset.category = game.category || 'general';
    card.dataset.userId = game.userId || 'jarcade';
    card.style.setProperty('--arc-card-color', options.color || '#25476c');

    const preview = art?.thumbnail || art?.src;
    image.addEventListener('error', () => {
      if (art?.thumbnail && image.getAttribute('src') === art.thumbnail) { image.src = art.src; return; }
      if (art && image.getAttribute('src') === art.src && thumb !== art.src) {
        if (custom) play.removeAttribute('data-landscape');
        image.src = thumb;
      } else window.JarcadeStorage.onThumbError(image, game.name);
    });
    image.src = preview || thumb;
    if (art) {
      play.dataset.landscape = '';
      play.style.setProperty('--arc-art-position', art.position);
    }

    if (game.uploadId) card.dataset.uploadId = game.uploadId;
    else {
      card.dataset.reportJar = game.jar || game.playArgs?.[0] || '';
      const registryGame = window.JarcadePublished?.find(card.dataset.reportJar);
      card.dataset.reportGameId = registryGame?.id ||
        (game.archived ? window.JarcadePublished?.catalogEntryId(game.category, game.name) : '') || '';
      if (game.playArgs?.length) play.dataset.playArgs = JSON.stringify(game.playArgs);
    }
    if (options.savedId) card.dataset.starKey = options.savedId;
    const playable = !options.unavailable && !!(game.uploadId || game.playArgs?.length);
    play.disabled = !playable;
    play.setAttribute('aria-label', playable ? `Play ${game.name}` : `${game.name} is unavailable`);
    play.addEventListener('click', () => (options.onPlay || launch)(game, play));
    if (!playable) {
      const label = document.createElement('span');
      label.className = 'arc-game-unavailable';
      label.textContent = options.unavailable || 'Unavailable';
      play.querySelector('.arc-game-play').replaceWith(label);
    }

    card.querySelector('.name').textContent = game.name;
    card.querySelector('.arc-game-genre').textContent = options.subtitle || '';
    const description = card.querySelector('.arc-game-description');
    if (options.description) {
      description.hidden = false;
      description.textContent = options.description;
    }

    card.querySelector('.card-uploader').href = `profile.html?user=${encodeURIComponent(card.dataset.userId)}`;
    const star = card.querySelector('.card-rating');
    const heart = card.querySelector('.favourite-icon');
    star.setAttribute('aria-label', `Star ${game.name}`);
    heart.setAttribute('aria-label', options.savedId ? `Remove ${game.name} from favourites` : `Favourite ${game.name}`);
    if (options.savedId) heart.dataset.gameId = options.savedId;
    card.querySelector('.card-report').setAttribute('aria-label', `Report ${game.name}`);
    star.addEventListener('click', () => window.incrementVote(star));
    heart.addEventListener('click', async () => {
      await window.toggleFavourite(heart);
      options.afterFavourite?.(card);
    });

    window.JarcadeSocial?.updateReportFlags?.(card);
    return card;
  }

  window.JarcadeCards = { create, catalogArgs, storedLaunch };
})();
