/* Browse playable games first. Archived titles load only when requested. */
(() => {
  'use strict';

  const genres = new Map(Object.entries({
    action: 'Action', adventure: 'Adventure', arcade: 'Arcade', casual: 'Casual',
    puzzle: 'Puzzle', racing: 'Racing', rpg: 'RPG', shooting: 'Shooting',
    simulation: 'Simulation', sports: 'Sports', strategy: 'Strategy',
    horror: 'Horror', general: 'General',
  }));
  const search = document.getElementById('headerSearchInput');
  const category = document.getElementById('categoryBtn');
  const menu = document.getElementById('categoryMenu');
  const playableOnly = document.getElementById('catalogPlayable');
  const sections = document.getElementById('gamesSections');
  const status = document.getElementById('catalogStatus');
  const empty = document.getElementById('catalogEmpty');
  const limit = 12;
  const archive = new Map();
  const windows = new Map();
  let filter = 'all';
  let started = 0;
  const params = new URLSearchParams(location.search);
  const initialGenre = params.get('genre') || location.hash.match(/^#section-([a-z]+)$/)?.[1];
  if (genres.has(initialGenre)) filter = initialGenre;
  search.value = (params.get('q') || '').slice(0, 160);

  function readArchive(key) {
    if (!archive.has(key)) {
      archive.set(key, fetch(`games/categories/${key}.json`).then(async (response) => {
        if (!response.ok) throw new Error('Could not load archived games');
        return response.json();
      }).catch((error) => {
        archive.delete(key);
        throw error;
      }));
    }
    return archive.get(key);
  }

  function makeButton(text, className = 'arc-button arc-secondary') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    return button;
  }

  function displayResults(title, entries, key) {
    const panel = document.createElement('section');
    panel.className = 'catalog-section';
    panel.id = 'section-' + key;
    const heading = document.createElement('h2');
    heading.className = 'arc-catalog-heading';
    heading.textContent = title;
    heading.id = 'genre-' + key;
    panel.setAttribute('aria-labelledby', heading.id);
    const list = document.createElement('div');
    list.className = 'arc-game-grid';
    const controls = document.createElement('div');
    controls.className = 'arc-more';
    const more = makeButton(`Show more ${title.toLowerCase()} games`);
    const fewer = makeButton('Show fewer games');
    controls.append(more, fewer);

    function draw(reveal = false) {
      const count = windows.get(key) || limit;
      const previousCount = list.childElementCount;
      const from = count < previousCount ? 0 : previousCount;
      if (!from) list.replaceChildren();
      for (const game of entries.slice(from, count)) {
        list.append(window.JarcadeCards.create(game, {
          subtitle: game.uploadId ? 'Community upload' : title,
          description: game.description || game.desc,
          unavailable: game.archived ? 'Archived' : '',
        }));
      }
      more.hidden = entries.length <= count;
      fewer.hidden = count <= limit;
      if (reveal) list.children[previousCount]?.querySelector('button:not(:disabled)')?.focus();
      window.initializeGameVotes?.(list);
    }

    more.addEventListener('click', () => {
      windows.set(key, (windows.get(key) || limit) + limit);
      draw(true);
    });
    fewer.addEventListener('click', () => {
      windows.set(key, limit);
      draw();
      more.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
    });
    panel.append(heading, list, controls);
    sections.append(panel);
    draw();
  }

  async function render() {
    const refresh = ++started;
    const term = search.value.trim().toLocaleLowerCase();
    const keys = filter === 'all' ? [...genres.keys()] : [filter];
    const showArchive = !playableOnly.checked;
    status.textContent = 'Loading games…';
    empty.hidden = true;
    sections.setAttribute('aria-busy', 'true');
    await window.JarcadePublished.load();
    const archived = showArchive ? await Promise.allSettled(keys.map(readArchive)) : [];
    if (refresh !== started) return;
    sections.replaceChildren();

    const official = window.JarcadePublished.all().filter((game) => game.jar && game.name);
    const uploads = window.JarcadeUploads?.getAll() || [];
    let count = 0;
    keys.forEach((key, index) => {
      const title = genres.get(key);
      const published = official.filter((game) => (genres.has(game.category) ? game.category : 'general') === key)
        .map((game) => ({ ...game, playArgs: window.JarcadeCards.catalogArgs(game) }));
      const community = uploads.filter((game) => (genres.has(game.category) ? game.category : 'general') === key)
        .map((game) => ({ ...game, uploadId: game.id }));
      const names = new Set([...published, ...community].map(({ name }) => name.toLocaleLowerCase()));
      const historical = archived[index]?.value || [];
      const archiveEntries = historical.filter((game) => {
        if (!game.n || names.has(game.n.toLocaleLowerCase())) return false;
        const id = window.JarcadePublished.catalogEntryId(key, game.n);
        return !window.JarcadePublished.isTitleHidden(key, game.n)
          && !['paused','blocked'].includes(window.JarcadePublished.policy(id)?.status);
      }).map((game) => ({ name: game.n, category: key, archived: true }));
      const results = [...published, ...community, ...archiveEntries].filter((game) => (
        !term || [game.name, game.publisher].some((text) => String(text || '').toLocaleLowerCase().includes(term))
      ));
      if (results.length) displayResults(title, results, key);
      count += results.length;
    });

    sections.setAttribute('aria-busy', 'false');
    status.textContent = `${count.toLocaleString()} ${count === 1 ? 'game' : 'games'}`;
    const failed = archived.some((result) => result.status === 'rejected');
    if (!count || failed) {
      const message = document.createElement('p');
      message.textContent = failed ? 'Some archived games could not be loaded.' : 'No games match your search and filters.';
      const action = makeButton(failed ? 'Retry' : 'Reset filters');
      empty.replaceChildren(message, action);
      empty.hidden = false;
      action.addEventListener('click', () => {
        if (!failed) {
          search.value = '';
          playableOnly.checked = true;
          setFilter('all');
        } else render();
      });
    }
  }

  const filterButtons = new Map([['all', 'All genres'], ...genres].map(([key, label]) => {
    const button = makeButton(label, 'arc-button');
    button.addEventListener('click', () => {
      setFilter(key);
      toggleMenu(false);
      category.focus();
    });
    menu.append(button);
    return [key, button];
  }));

  function toggleMenu(open) {
    menu.classList.toggle('show', open);
    category.setAttribute('aria-expanded', String(open));
    if (open) filterButtons.get(filter).focus();
  }

  function setFilter(key) {
    filter = key;
    category.textContent = (genres.get(key) || 'All genres') + ' ▾';
    for (const [value, button] of filterButtons) button.setAttribute('aria-pressed', String(value === key));
    windows.clear();
    render();
  }

  let searchTimer;
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      windows.clear();
      render();
    }, 120);
  });
  search.form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearTimeout(searchTimer);
    windows.clear();
    render();
    sections.focus({ preventScroll: true });
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && search.value) {
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  playableOnly.addEventListener('change', () => {
    windows.clear();
    render();
  });
  category.addEventListener('click', () => toggleMenu(!menu.classList.contains('show')));
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.games-dropdown')) toggleMenu(false);
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    toggleMenu(false);
    category.focus();
  });
  window.addEventListener('jarcade:uploads-changed', render);
  const backToTop = document.getElementById('backToTopBtn');
  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    search.focus({ preventScroll: true });
  });
  window.addEventListener('scroll', () => backToTop.classList.toggle('visible', window.scrollY > 320), { passive: true });
  setFilter(filter);
})();
