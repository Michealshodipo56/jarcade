/* The personal library stays backed by the signed-in account. */
(() => {
  'use strict';

  const grid = document.getElementById('favourite-list');
  const count = document.getElementById('favouritesCount');
  const empty = document.getElementById('favouritesState');
  const search = document.getElementById('favouritesSearch');
  let games = [];

  function showState(message, label, href) {
    const copy = document.createElement('p');
    copy.textContent = message;
    empty.replaceChildren(copy);
    if (label) {
      const action = document.createElement(href ? 'a' : 'button');
      action.className = 'arc-button arc-secondary';
      action.textContent = label;
      if (href) action.href = href;
      else {
        action.type = 'button';
        action.addEventListener('click', boot);
      }
      empty.append(action);
    }
    empty.hidden = false;
  }

  function render() {
    const query = search.value.trim().toLocaleLowerCase();
    const filtered = games.filter((game) => String(game.name || '').toLocaleLowerCase().includes(query));
    count.textContent = `${filtered.length} ${filtered.length === 1 ? 'game' : 'games'}`;
    grid.replaceChildren();
    empty.hidden = !!filtered.length;
    if (!filtered.length) {
      showState(games.length ? 'No favourites match your search.' : 'Save a game from the catalog to find it here.', 'Browse games', 'games.html');
      return;
    }

    for (const game of filtered) {
      const launch = window.JarcadeCards.storedLaunch(game);
      const uploaded = launch.uploadId && (window.JarcadeUploads?.getAll() || []).find((item) => item.id === launch.uploadId);
      const unavailable = launch.uploadId ? !uploaded
        : !launch.playArgs?.length || window.JarcadePublished.isJarHidden(launch.playArgs[0])
          || !window.JarcadeJars.canPlay(...launch.playArgs);
      grid.append(window.JarcadeCards.create({ ...game, ...uploaded, ...launch }, {
        savedId: game.gameId,
        subtitle: launch.published?.publisher || (uploaded ? 'Community upload' : 'Java ME'),
        unavailable,
        afterFavourite: (card) => {
          games = window.getFavourites();
          if (games.some((saved) => saved.gameId === game.gameId)) return;
          const next = card.nextElementSibling || card.previousElementSibling;
          render();
          const nextTitle = next?.querySelector('.name')?.textContent;
          const focusTarget = [...grid.children].find((item) => item.querySelector('.name')?.textContent === nextTitle);
          (focusTarget?.querySelector('.favourite-icon') || search).focus();
        },
      }));
    }
    window.initializeGameVotes(grid);
  }

  async function boot() {
    count.textContent = '';
    grid.replaceChildren();
    search.closest('label').hidden = true;
    showState('Loading your favourites…');
    await window.JarcadeAuth.whenReady().catch(() => {});
    if (!window.JarcadeAuth.isLoggedIn()) {
      showState('Sign in to see the games you’ve saved across devices.', 'Sign in', 'login.html');
      return;
    }
    try {
      [games] = await Promise.all([
        window.syncFavouritesFromServer(),
        window.JarcadePublished.load(),
        window.JarcadeJars.load(),
        window.JarcadeUploads?.syncFromServer(),
      ]);
      search.closest('label').hidden = false;
      render();
    } catch {
      showState('Could not load your favourites.', 'Try again');
    }
  }

  search.addEventListener('input', render);
  boot();
})();
