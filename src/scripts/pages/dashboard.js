/* Dashboard discovery uses the shared catalog, community feed and game launcher. */
(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const search = byId('headerSearchInput');
  const library = byId('arc-library');
  const grid = byId('arc-games');
  const filters = byId('arc-filters');
  const more = byId('arc-more');
  const stateMessage = byId('arc-games-state');
  const featurePicks = byId('arc-feature-picks');
  const featurePlay = byId('arc-feature-play');
  const launchStatus = byId('arc-launch-status');

  const PAGE_SIZE = 12;
  const featuredArt = new Map([
    ['asphalt_nitro_259440', { src: 'images/asphalt-nitro.webp', position: '58% 22%' }],
    ['nova_3_261193', { src: 'images/nova.webp', position: '66% 30%' }],
    ['spider-man_39c2xapj', { src: 'images/spider-man.webp', position: '63% 35%' }],
  ]);
  const genreColors = {
    racing: '#20425e', adventure: '#574734', action: '#4d2d46',
    shooting: '#2e3970', simulation: '#335352', strategy: '#29404e',
  };

  let catalog = [];
  let selection = 'all';
  let visibleLimit = PAGE_SIZE;
  let ready = false;
  let featured = [];
  let featureId = '';
  let launchInProgress = false;
  let historyLoading = false;
  let historySignature = "";
  const cards = new Map();

  function genreLabel(category) {
    return category.replace(/[-_]/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function makeButton(text, cssClass) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = cssClass;
    button.textContent = text;
    return button;
  }

  function coverImage(image, game, artwork = '') {
    const thumb = window.JarcadeStorage.thumbSrc(game);
    image.addEventListener('error', () => {
      if (artwork && image.getAttribute('src') === artwork && thumb !== artwork) image.src = thumb;
      else window.JarcadeStorage.onThumbError(image, game.name);
    });
    image.src = artwork || thumb;
  }

  async function launchGame(game, trigger) {
    if (!game || launchInProgress) return;
    launchInProgress = true;
    trigger.setAttribute('aria-busy', 'true');
    launchStatus.textContent = `Preparing ${game.name}…`;
    try {
      if (game.uploadId) await window.JarcadeUploads.play(game.uploadId);
      else await window.requestPlayGame(...game.playArgs);
    } catch {
      window.showNotification?.('Could not open this game. Try again.', 'error');
    } finally {
      trigger.removeAttribute('aria-busy');
      launchStatus.textContent = '';
      launchInProgress = false;
    }
  }

  function renderFeature(game) {
    const visual = byId('arc-feature-visual');
    const meta = byId('arc-feature-meta');
    featureId = game?.key || '';
    visual.replaceChildren();
    byId('arc-feature-title').textContent = game?.name || 'The arcade';
    byId('arc-feature-desc').textContent = game?.description || 'Discover classic Java games you can play in your browser.';
    meta.hidden = !game;
    featurePlay.hidden = !game;
    if (game) {
      const art = featuredArt.get(game.id);
      const image = document.createElement('img');
      image.alt = '';
      image.decoding = 'async';
      image.fetchPriority = 'high';
      if (!art) image.className = 'arc-feature-thumb';
      visual.style.setProperty('--arc-art-position', art?.position || '');
      coverImage(image, game, art?.src);
      visual.append(image);
      meta.textContent = [genreLabel(game.category), game.publisher || (game.uploadId ? 'Community upload' : 'Java ME')].join(' · ');
      featurePlay.setAttribute('aria-label', `Play ${game.name}`);
    }
    Array.from(featurePicks.children).forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.gameKey === featureId));
    });
  }

  function refreshFeature() {
    const official = catalog.filter((game) => !game.uploadId);
    const curated = Array.from(featuredArt.keys())
      .map((id) => official.find((game) => game.id === id)).filter(Boolean);
    const fallback = official.length ? official : catalog;
    const next = [...curated, ...fallback.filter((game) => !curated.includes(game))].slice(0, 3);
    if (next.map(({ key }) => key).join() === featured.map(({ key }) => key).join()
      && (next.length || ready && byId('arc-feature-desc').textContent !== 'Loading the arcade library…')) return;
    featured = next;
    featurePicks.replaceChildren();
    featurePicks.hidden = featured.length < 2;
    featurePicks.style.setProperty('--arc-picks', featured.length);
    for (const game of featured) {
      const button = makeButton('', 'arc-pick');
      button.dataset.gameKey = game.key;
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      coverImage(image, game, featuredArt.get(game.id)?.src);
      const name = document.createElement('span');
      name.textContent = game.name;
      button.append(image, name);
      button.addEventListener('click', () => renderFeature(game));
      featurePicks.append(button);
    }
    renderFeature(featured.find((game) => game.key === featureId) || featured[0]);
  }

  function gameCard(game) {
    const signature = JSON.stringify([game.name, game.userId, game.category, game.thumbnail, game.thumb, game.playArgs]);
    const previous = cards.get(game.key);
    if (previous?.signature === signature) return previous.card;
    const card = byId('arc-game-card').content.firstElementChild.cloneNode(true);
    const play = card.querySelector('.play-overlay');
    const image = play.querySelector('img');
    const art = featuredArt.get(game.id);
    card.dataset.category = game.category;
    card.dataset.userId = game.userId || 'jarcade';
    card.style.setProperty('--arc-card-color', genreColors[game.category] || '#25476c');
    coverImage(image, game, art?.src);
    if (art) {
      play.dataset.landscape = '';
      play.style.setProperty('--arc-art-position', art.position);
    }
    if (game.uploadId) card.dataset.uploadId = game.uploadId;
    else play.dataset.playArgs = JSON.stringify(game.playArgs);
    play.setAttribute('aria-label', `Play ${game.name}`);
    play.addEventListener('click', () => launchGame(game, play));
    card.querySelector('.name').textContent = game.name;
    card.querySelector('.arc-game-genre').textContent = genreLabel(game.category) + (game.uploadId ? ' · Community' : '');
    card.querySelector('.card-uploader').href = `profile.html?user=${encodeURIComponent(card.dataset.userId)}`;
    const star = card.querySelector('.card-rating');
    const heart = card.querySelector('.favourite-icon');
    star.setAttribute('aria-label', `Star ${game.name}`);
    heart.setAttribute('aria-label', `Save ${game.name} to favourites`);
    card.querySelector('.card-report').setAttribute('aria-label', `Report ${game.name}`);
    star.addEventListener('click', () => window.incrementVote(star));
    heart.addEventListener('click', () => window.toggleFavourite(heart));
    cards.set(game.key, { signature, card });
    return card;
  }

  function renderLibrary() {
    const query = search.value.trim().toLocaleLowerCase();
    byId('arc-home-content').hidden = !!query;
    const matches = catalog.filter((game) => (
      (selection === 'all' || game.category === selection) &&
      (!query || [game.name, genreLabel(game.category), game.publisher, game.description, game.uploadId && 'Community'].filter(Boolean)
        .some((text) => text.toLocaleLowerCase().includes(query)))
    ));
    const nodes = matches.slice(0, visibleLimit).map(gameCard);
    const current = Array.from(grid.children);
    if (nodes.length !== current.length || nodes.some((node, index) => node !== current[index])) {
      const focused = document.activeElement;
      grid.replaceChildren(...nodes);
      if (grid.contains(focused)) focused.focus({ preventScroll: true });
      window.initializeGameVotes(grid);
    }
    grid.setAttribute('aria-busy', String(!ready));
    byId('arc-count').textContent = ready
      ? `${matches.length} ${matches.length === 1 ? 'game' : 'games'}`
      : '';
    stateMessage.hidden = !!nodes.length;
    more.hidden = matches.length <= visibleLimit;
    if (nodes.length) return;

    let message = 'Loading games…';
    if (ready) message = query || selection !== 'all'
      ? 'No games match your search and filters.'
      : 'No games are available right now.';
    const copy = document.createElement('p');
    copy.textContent = message;
    stateMessage.replaceChildren(copy);
    if (ready) {
      const reset = makeButton(query || selection !== 'all' ? 'Clear filters' : 'Reload library', 'arc-button arc-secondary');
      reset.addEventListener('click', () => {
        if (!query && selection === 'all') {
          window.location.reload();
          return;
        }
        search.value = '';
        setGenre('all');
        goToLibrary();
      });
      stateMessage.append(reset);
    }
  }

  function setGenre(category) {
    selection = category;
    visibleLimit = PAGE_SIZE;
    Array.from(filters.children).forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.genre === category));
    });
    renderLibrary();
  }

  function renderGenres() {
    const genres = ['all', ...new Set(catalog.map((game) => game.category).filter(Boolean).sort())];
    if (!genres.includes(selection)) selection = 'all';
    if (genres.map(String).join() === Array.from(filters.children, (button) => button.dataset.genre).join()) return;
    filters.replaceChildren();
    for (const genre of genres) {
      const button = makeButton(genre === 'all' ? 'All games' : genreLabel(genre), 'arc-button arc-filter');
      button.dataset.genre = genre;
      button.setAttribute('aria-pressed', String(selection === genre));
      button.addEventListener('click', () => setGenre(genre));
      filters.append(button);
    }
  }

  function renderHistory() {
    const section = byId('arc-history');
    const signedIn = window.JarcadeAuth.isLoggedIn();
    const recent = (window.getRecentPlays?.() || []).map((entry) => {
      const uploadId = String(entry.gameId || '').startsWith('upload-')
        ? entry.gameId.slice(7)
        : String(entry.play || '').match(/JarcadeUploads\s*\.play\(['"]([^'"]+)/)?.[1];
      const official = window.JarcadePublished.find(entry.jar);
      return catalog.find((game) => uploadId ? game.uploadId === uploadId : official && game.id === official.id);
    }).filter(Boolean);
    const signature = JSON.stringify([signedIn, historyLoading, recent.map((game) => game.key)]);
    if (signature === historySignature) return;
    historySignature = signature;
    const heading = document.createElement('div');
    heading.className = 'arc-section-heading';
    heading.innerHTML = '<h2 id="arc-history-title">Continue playing</h2>';
    section.replaceChildren(heading);
    if (signedIn && recent.length) {
      const list = document.createElement('div');
      list.className = 'arc-history-list';
      for (const game of [...new Set(recent)].slice(0, 3)) {
        const button = makeButton('', 'arc-button arc-history-entry');
        const image = document.createElement('img');
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        coverImage(image, game);
        const name = document.createElement('span');
        name.textContent = game.name;
        button.innerHTML = '<svg class="arc-icon" aria-hidden="true"><use href="#arc-play"/></svg>';
        button.prepend(image, name);
        button.setAttribute('aria-label', `Play ${game.name} again`);
        button.addEventListener('click', () => launchGame(game, button));
        list.append(button);
      }
      section.append(list);
      return;
    }
    const empty = document.createElement('div');
    empty.className = 'arc-history-empty';
    empty.innerHTML = '<svg class="arc-icon" aria-hidden="true"><use href="#arc-clock"/></svg>';
    const copy = document.createElement('span');
    copy.textContent = !signedIn ? 'Sync your play history across devices.'
      : historyLoading ? 'Loading your play history…' : 'Games you play will appear here.';
    empty.append(copy);
    if (!signedIn) {
      const signIn = document.createElement('a');
      signIn.className = 'arc-text-link';
      signIn.href = 'login.html';
      signIn.textContent = 'Sign in';
      empty.append(signIn);
    }
    section.append(empty);
  }

  function refreshCatalog() {
    const official = window.JarcadePublished.all().filter((game) => game.jar && game.name)
      .map((game) => ({
        ...game,
        key: `catalog:${game.id || game.jar}`,
        category: game.category || 'general',
        description: game.desc,
        playArgs: [game.jar, game.className, game.canvasSize, ...(game.devices?.includes('mobile')
          ? [game.jar, game.className, game.canvasSize] : [])],
      }));
    const community = (window.JarcadeUploads?.getAll() || []).map((game) => ({
      ...game,
      key: `upload:${game.id}`,
      uploadId: game.id,
      category: game.category || 'general',
    }));
    catalog = [...official, ...community];
    const keys = new Set(catalog.map((game) => game.key));
    for (const key of cards.keys()) {
      if (!keys.has(key)) cards.delete(key);
    }
    renderGenres();
    refreshFeature();
    renderLibrary();
    renderHistory();
  }

  function goToLibrary() {
    library.scrollIntoView({ block: 'start' });
    byId('arc-library-title').focus({ preventScroll: true });
  }

  async function refreshHistory() {
    historyLoading = window.JarcadeAuth.isLoggedIn();
    renderHistory();
    await window.syncRecentPlaysFromServer?.();
    historyLoading = false;
    renderHistory();
  }

  featurePlay.addEventListener('click', () => launchGame(featured.find(({ key }) => key === featureId), featurePlay));
  byId('arc-feature-browse').addEventListener('click', (event) => {
    event.preventDefault();
    goToLibrary();
  });
  more.addEventListener('click', () => {
    const previousCount = grid.childElementCount;
    visibleLimit += PAGE_SIZE;
    renderLibrary();
    grid.children[previousCount]?.querySelector('.play-overlay')?.focus();
  });
  search.addEventListener('input', () => {
    visibleLimit = PAGE_SIZE;
    renderLibrary();
    if (search.value.trim()) window.scrollTo(0, 0);
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      goToLibrary();
    }
    if (event.key === 'Escape' && search.value) {
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  window.addEventListener('jarcade:uploads-changed', refreshCatalog);
  document.addEventListener('jarcade:auth-changed', refreshHistory);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) refreshHistory();
  });
  window.JarcadePublished.load().finally(() => {
    ready = true;
    refreshCatalog();
  });
  renderHistory();
})();
