/**
 * JARCADE dashboard — particles + soft hero slideshow
 */
(function () {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  const SLIDE_META = [
    { title: 'God of War', sub: 'Epic Norse action — classic J2ME betrayal awaits.', badge: 'Trending' },
    { title: 'Gangstar Rio', sub: 'Open-world crime in the city of saints.', badge: 'Classic' },
    { title: 'Dark Knight', sub: 'Save Gotham in this mobile legend.', badge: 'Action' },
    { title: 'Featured Hit', sub: 'Rediscover the golden age of Java gaming.', badge: 'Featured' },
    { title: 'PES 2020', sub: 'Pro Evolution Soccer — mobile football glory.', badge: 'Sports' },
    { title: 'Asphalt 6', sub: 'Adrenaline racing, rebuilt for the browser.', badge: 'Racing' },
    { title: 'Arcade Classic', sub: 'Pure nostalgia, zero installs.', badge: 'Arcade' },
    { title: 'Strategy Pick', sub: 'Think fast. Play forever.', badge: 'Strategy' },
    { title: 'Adventure', sub: 'Stories that defined an era of mobile.', badge: 'Adventure' },
    { title: 'Call of Duty 2', sub: 'WWII mobile warfare, in your browser.', badge: 'Shooter' },
  ];

  const SPOTLIGHT_POOL = [
    {
      title: 'God of War',
      img: 'https://i.ytimg.com/vi/Lu4tU-phRtQ/hq720.jpg?sqp=-oaymwEhCK4FEIIDSFryq4qpAxMIARUAAAAAGAElAADIQj0AgKJD&rs=AOn4CLAOKftHsKRXybQ4JtWlNtNbmCffTA',
      tone: 'cyan',
      playArgs: ['godofwar2.jar', 'GOWMIDlet', 'size-240x320'],
    },
    {
      title: 'Gangstar Rio',
      img: 'https://upload.wikimedia.org/wikipedia/en/7/75/Gangstar_Rio_City_of_Saints.png',
      tone: 'sky',
      playArgs: ['gangstar_rio_city_touch_480x800.jar', 'GloftGRIO', 'size-480x800'],
    },
    {
      title: 'Batman',
      img: 'https://townsquare.media/site/442/files/2012/05/tdk-poster-1.jpg?w=780&q=75',
      tone: 'cyan',
      playArgs: ['batmannoki_8Qi8Psx7.jar', 'GloftTDKM', 'size-240x320'],
    },
    {
      title: 'PES 2020',
      img: 'images/images (5).jfif',
      tone: 'teal',
      playArgs: ['pes2020.jar', 'a', 'size-240x320'],
    },
    {
      title: 'Asphalt 6',
      img: 'images/images (6).jfif',
      tone: 'gold',
      playArgs: ['asphalt_6_adrenalin_480x800_260848.jar', 'GloftASP6', 'size-480x800'],
    },
    {
      title: 'Black Myth',
      img: 'https://upload.wikimedia.org/wikipedia/en/c/c5/Black_Myth_Wukong_cover_art.jpg',
      tone: 'teal',
      playArgs: ['wukong.jar', 'CMIDlet', 'size-240x320'],
    },
    {
      title: 'Call of Duty 2',
      img: 'images/game10.jpg',
      tone: 'sky',
      playArgs: ['call_of_duty_2_240x320-9173.jar', 'CODII', 'size-240x320'],
    },
    {
      title: "Assassin's Creed",
      img: "images/Assassin's_Creed.webp",
      tone: 'gold',
      playArgs: ['assassins_creed_258756.jar', 'GloftASCR', 'size-480x800'],
    },
    {
      title: 'GTA Mobile',
      img: 'java/img/gta.png',
      tone: 'gold',
      playArgs: ['gta.jar', 'SaintsRow2', 'size-240x320'],
    },
    {
      title: 'Gangstar Vegas',
      img: 'images/images (2).jfif',
      tone: 'sky',
      playArgs: ['gangstar_rio_city_touch_480x800.jar', 'GloftGRIO', 'size-480x800'],
    },
    {
      title: 'Arcade Hit',
      img: 'images/images (7).jfif',
      tone: 'cyan',
      playArgs: ['pes2020.jar', 'a', 'size-240x320'],
    },
  ];

  const TONES = ['cyan', 'sky', 'gold', 'teal'];

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function playSpotlightGame(game) {
    if (typeof window.requestPlayGame === 'function') {
      window.requestPlayGame(...game.playArgs);
      return;
    }
    if (typeof window.openChoiceModal === 'function') {
      window.openChoiceModal(...game.playArgs);
    }
  }

  function renderSpotlightCard(game, index) {
    const tone = game.tone || TONES[index % TONES.length];
    const starKey = game.playArgs?.[0] ? `jar-${String(game.playArgs[0]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}` : '';
    return `
      <article class="spot-card" data-tone="${tone}" data-spot-index="${index}" data-star-key="${starKey}">
        <div class="spot-top">
          <h3 class="spot-title">${game.title}</h3>
          <span class="spot-count" data-star-count><i class="fa-solid fa-star"></i> 0</span>
        </div>
        <div class="spot-art">
          <img loading="lazy" src="${game.img}" alt="${game.title}">
        </div>
        <button type="button" class="spot-play">
          <i class="fa-solid fa-play"></i> Play
        </button>
      </article>
    `;
  }

  async function syncSpotlightStars(container) {
    if (!container) return;
    const cards = [...container.querySelectorAll('.spot-card[data-star-key]')];
    const ids = cards.map((c) => c.dataset.starKey).filter(Boolean);
    if (!ids.length) return;

    let map = {};
    if (typeof window.fetchStarStats === 'function') {
      const stats = await window.fetchStarStats(ids);
      map = stats.counts || {};
    } else {
      const apiBase = (window.JarcadeAuth?.API_BASE || window.JARCADE_API_URL || '').replace(/\/$/, '');
      if (!apiBase) return;
      try {
        const headers = { Accept: 'application/json' };
        const token = window.JarcadeAuth?.getToken?.();
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`${apiBase}/stars?ids=${encodeURIComponent(ids.join(','))}`, { headers });
        if (!res.ok) return;
        const data = await res.json();
        (data.games || []).forEach((g) => { map[g.id] = Number(g.count) || 0; });
      } catch {
        return;
      }
    }

    cards.forEach((card) => {
      const el = card.querySelector('[data-star-count]');
      if (el) el.innerHTML = `<i class="fa-solid fa-star"></i> ${map[card.dataset.starKey] || 0}`;
    });
  }

  function initSpotlight() {
    const container = document.getElementById('dashSpotlight');
    if (!container) return;

    const published = publishedCards().map((game, i) => ({
      title: game.name,
      img: game.img,
      tone: TONES[i % TONES.length],
      playArgs: game.playArgs,
    }));
    const pool = (published.length ? published : SPOTLIGHT_POOL).filter(isVisibleCatalogCard);
    const picks = shuffle(pool).slice(0, 4);
    container._spotlightPicks = picks;
    container.innerHTML = picks.map(renderSpotlightCard).join('');
    container.dataset.playBound = 'false';
    syncSpotlightStars(container);

    if (container.dataset.spotClickBound !== 'true') {
      container.dataset.spotClickBound = 'true';
      container.addEventListener('click', (e) => {
        const card = e.target.closest('.spot-card');
        if (!card || card.classList.contains('is-unavailable')) return;
        const index = Number(card.dataset.spotIndex);
        const game = container._spotlightPicks?.[index];
        if (game) playSpotlightGame(game);
      });
    }

    initSpotlightAvailability();
  }

  function initParticles() {
    if (window.JarcadeDashParticles) {
      window.JarcadeDashParticles.init('dashParticleCanvas');
    }
  }

  function ensureOverlay(slide, index) {
    if (slide.querySelector('.slide-overlay')) return;

    const meta = SLIDE_META[index] || SLIDE_META[0];
    const overlay = document.createElement('div');
    overlay.className = 'slide-overlay';
    overlay.innerHTML = `
      <span class="slide-badge">${meta.badge}</span>
      <h2 class="slide-title">${meta.title}</h2>
      <p class="slide-sub">${meta.sub}</p>
      <button type="button" class="slide-cta" data-slide-cta>
        <i class="fa-solid fa-play" aria-hidden="true"></i>
        Play Now
      </button>
    `;
    slide.appendChild(overlay);

    const cta = overlay.querySelector('[data-slide-cta]');
    if (cta) {
      cta.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const trending = document.getElementById('trending');
        if (trending) {
          trending.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }
  }

  function initHeroSlideshow() {
    const container = document.querySelector('.slideshow-container');
    if (!container) return;

    const slides = Array.from(container.querySelectorAll('.mySlides'));
    const bars = Array.from(container.querySelectorAll('.slide-bar'));
    if (!slides.length) return;

    slides.forEach((slide, i) => ensureOverlay(slide, i));

    let index = 0;
    let timer = 0;
    const DURATION = prefersReduced ? 6000 : 4000;

    function show(i) {
      slides.forEach((slide, n) => {
        slide.classList.toggle('is-active', n === i);
        slide.style.display = '';
      });
      bars.forEach((bar, n) => {
        bar.classList.remove('active');
        const fill = bar.querySelector('.slide-bar-fill');
        if (fill) {
          fill.style.animation = 'none';
          // force reflow so animation can restart
          void fill.offsetWidth;
          fill.style.animation = '';
        }
        if (n === i) bar.classList.add('active');
      });
      index = i;
    }

    function next() {
      show((index + 1) % slides.length);
      timer = window.setTimeout(next, DURATION);
    }

    // Override legacy slideshow.js interval by freezing its display toggles
    // after we take over with crossfade classes.
    show(0);
    timer = window.setTimeout(next, DURATION);

    container.addEventListener('mouseenter', () => {
      if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
    });

    container.addEventListener('mouseleave', () => {
      if (!timer) timer = window.setTimeout(next, DURATION);
    });
  }

  function softReady() {
    requestAnimationFrame(() => {
      document.body.classList.add('is-ready');
    });
  }

  function initPopularNav() {
    const track = document.getElementById('popularScroll');
    const prev = document.getElementById('prevPopularBtn');
    const next = document.getElementById('nextPopularBtn');
    if (!track) return;

    const step = () => Math.min(320, Math.max(180, track.clientWidth * 0.7));

    if (prev) {
      prev.addEventListener('click', () => {
        track.scrollBy({ left: -step(), behavior: prefersReduced ? 'auto' : 'smooth' });
      });
    }
    if (next) {
      next.addEventListener('click', () => {
        track.scrollBy({ left: step(), behavior: prefersReduced ? 'auto' : 'smooth' });
      });
    }
  }

  const SCROLL_GAMES = [
    {
      name: 'God of War: Betrayal',
      desc: 'Epic Norse adventure with Kratos in this classic J2ME action game.',
      img: 'https://i.ytimg.com/vi/Lu4tU-phRtQ/hq720.jpg?sqp=-oaymwEhCK4FEIIDSFryq4qpAxMIARUAAAAAGAElAADIQj0AgKJD&rs=AOn4CLAOKftHsKRXybQ4JtWlNtNbmCffTA',
      playArgs: ['godofwar2.jar', 'GOWMIDlet', 'size-240x320'],
    },
    {
      name: 'Gangstar Rio',
      desc: 'Explore the city of Rio de Janeiro in this open-world crime adventure.',
      img: 'https://upload.wikimedia.org/wikipedia/en/7/75/Gangstar_Rio_City_of_Saints.png',
      playArgs: ['gangstar_rio_city_touch_480x800.jar', 'GloftGRIO', 'size-480x800'],
    },
    {
      name: 'Batman: The Dark Knight',
      desc: 'Become the Caped Crusader and save Gotham from the Joker.',
      img: 'https://townsquare.media/site/442/files/2012/05/tdk-poster-1.jpg?w=780&q=75',
      playArgs: ['batmannoki_8Qi8Psx7.jar', 'GloftTDKM', 'size-240x320'],
    },
    {
      name: 'PES 2020',
      desc: 'Experience realistic soccer gameplay and controls in PES mobile.',
      img: 'images/images (5).jfif',
      playArgs: ['pes2020.jar', 'a', 'size-240x320'],
    },
    {
      name: 'Asphalt 6: Adrenaline',
      desc: 'The ultimate racing game for mobile returns with more speed!',
      img: 'images/images (6).jfif',
      playArgs: ['asphalt_6_adrenalin_480x800_260848.jar', 'GloftASP6', 'size-480x800'],
    },
    {
      name: 'Black Myth: Wukong',
      desc: 'Retro 8-bit action adventure inspired by the legendary Sun Wukong.',
      img: 'images/images (8).jfif',
      playArgs: ['wukong.jar', 'CMIDlet', 'size-240x320'],
    },
    {
      name: 'Call of Duty 2',
      desc: 'Intense WWII shooter adapted for classic mobile devices.',
      img: 'images/game10.jpg',
      playArgs: ['call_of_duty_2_240x320-9173.jar', 'CODII', 'size-240x320'],
    },
    {
      name: 'The Avengers Mobile',
      desc: "Play as Earth's mightiest heroes and stop Loki's invasion.",
      img: 'https://upload.wikimedia.org/wikipedia/en/8/8a/The_Avengers_%282012_film%29_poster.jpg',
      playArgs: ['the_avengers_touch_480x800_259321.jar', 'GloftAVEN', 'size-480x800'],
    },
    {
      name: 'Thor: The Dark World',
      desc: 'Wield Mjolnir as Thor and battle across the Nine Realms.',
      img: 'https://m.media-amazon.com/images/I/91e-uBynkTL._AC_UF894,1000_QL80_.jpg',
      playArgs: ['thor_the_dark_world_320x240_253099.jar', 'GloftTR2M', 'size-320x240', 'thor_the_dark_world_480x800_touch_192928.jar', 'GloftTR2M', 'size-480x800'],
    },
    {
      name: 'Super Bomberman',
      desc: 'Plant bombs strategically to clear blocks and blow up enemies.',
      img: 'https://upload.wikimedia.org/wikipedia/en/b/be/Super_Bomberman_box_front.jpg',
      playArgs: ['super_bomberman_240x320-117069.jar', 'SB', 'size-240x320'],
    },
    {
      name: 'Mafia Driver: NY',
      desc: 'Test your precision driving and parking skills in the city.',
      img: 'https://m.media-amazon.com/images/I/81xU+cQ65QL._AC_UF1000,1000_QL80_.jpg',
      playArgs: ['xiii.jar', 'ParkingGameMidlet', 'size-240x320'],
    },
    {
      name: "Scarlotti's Mafia War",
      desc: 'Rise through the ranks of the underworld in this gritty action game.',
      img: 'https://ps2media.ign.com/ps2/image/object/757/757154/MafiaWarsScarlotti.jpg',
      playArgs: ['scarlottis_mafia_war_240x320_157342.jar', 'Family', 'size-240x320'],
    },
    {
      name: 'GTA 5 Mobile (SR2)',
      desc: 'Explore massive open streets, hijack cars and complete missions.',
      img: 'java/img/gta.png',
      playArgs: ['gta.jar', 'SaintsRow2', 'size-240x320'],
    },
    {
      name: 'Gangstar Vegas',
      desc: 'Build your empire in the neon-soaked streets of Vegas.',
      img: 'images/images (2).jfif',
      playArgs: ['gangstar_rio_city_touch_480x800.jar', 'GloftGRIO', 'size-480x800'],
    },
    {
      name: "Assassin's Creed",
      desc: 'Relive the Crusades as Altaïr in this Gameloft classic — stealth, parkour, and assassinations across the Holy Land.',
      img: "images/Assassin's_Creed.webp",
      jar: 'assassins_creed_258756.jar',
      playArgs: ['assassins_creed_258756.jar', 'GloftASCR', 'size-480x800'],
    },
    {
      name: 'Arcade Classic',
      desc: 'Pure nostalgic action from the golden age of Java gaming.',
      img: 'images/images (7).jfif',
      playArgs: ['pes2020.jar', 'a', 'size-240x320'],
    },
  ];

  const ACTION_GAMES = [
    SCROLL_GAMES[6],  // COD2
    SCROLL_GAMES[7],  // Avengers
    SCROLL_GAMES[8],  // Thor
    SCROLL_GAMES[14], // Assassin's Creed
    SCROLL_GAMES[0],  // GOW
    SCROLL_GAMES[2],  // Batman
    SCROLL_GAMES[1],  // Gangstar
    SCROLL_GAMES[9],  // Bomberman
    SCROLL_GAMES[10], // Mafia Driver
    SCROLL_GAMES[11], // Scarlotti
    SCROLL_GAMES[12], // GTA
    SCROLL_GAMES[5],  // Wukong
    SCROLL_GAMES[4],  // Asphalt
    SCROLL_GAMES[13], // Gangstar Vegas
    SCROLL_GAMES[3],  // PES
    SCROLL_GAMES[15], // Arcade Classic
  ];

  function catalogGameToCard(game) {
    const mobile = (game.devices || []).includes('mobile');
    const playArgs = mobile
      ? [game.jar, game.className, game.canvasSize, game.jar, game.className, game.canvasSize]
      : [game.jar, game.className, game.canvasSize];
    return {
      name: game.name,
      desc: game.desc,
      img: game.thumb,
      jar: game.jar,
      thumbnail: game.thumb,
      playArgs,
    };
  }

  function publishedCards() {
    const list = window.JarcadePublished?.all?.() || [];
    return list.map(catalogGameToCard);
  }

  function isVisibleCatalogCard(game) {
    return [game.jar, game.playArgs?.[0], game.playArgs?.[3]]
      .every(jar => !window.JarcadePublished?.isJarHidden?.(jar));
  }

  function isGamePlayable(game) {
    if (!game?.playArgs?.length) return false;
    if (window.JarcadePublished?.find?.(game.playArgs[0]) || window.JarcadePublished?.find?.(game.jar)) {
      return true;
    }
    if (!window.JarcadeJars?.isLoaded?.()) return true;
    return window.JarcadeJars.canPlay(...game.playArgs);
  }

  function escapeAttr(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;');
  }

  function renderGameCard(game) {
    const name = escapeAttr(game.name);
    const desc = escapeAttr(game.desc);
    const img = escapeAttr(window.JarcadeStorage?.thumbSrc?.(game) || game.img);
        const playable = isGamePlayable(game);
    const playArgs = JSON.stringify(game.playArgs || []).replace(/"/g, '&quot;');
    return `
      <div class="game${playable ? '' : ' is-unavailable'}" data-user-id="jarcade">
        <div class="game-img-div">
          <img loading="lazy" src="${img}" alt="${name}" onerror="window.JarcadeStorage?.onThumbError(this, '${name}')">
          <div class="play-overlay${playable ? '' : ' is-unavailable'}" data-play-args="${playArgs}" title="${playable ? 'Play' : 'Not available yet'}">
            <i class="fa-solid fa-gamepad"></i>
          </div>
          <div class="card-rating" onclick="incrementVote(this); event.stopPropagation();">
            <i class="fa-regular fa-star"></i>
            <span class="count">0</span>
          </div>
        </div>
        <div class="game-text">
          <div class="name">${name}</div>
          ${desc}
          <div class="star">
            ${window.JarcadeSocial?.metaActionsHTML?.({ userId: 'jarcade' }) || `
            <div class="card-meta-actions">
              <a class="card-meta-btn card-uploader" href="profile.html?user=jarcade" title="Uploader profile" aria-label="Uploader profile"><i class="fa-solid fa-user"></i></a>
              <button type="button" class="card-meta-btn card-report" title="Report this game" aria-label="Report this game"><i class="fa-solid fa-flag"></i></button>
            </div>`}
            <i class="fa-regular fa-heart favourite-icon" onclick="toggleFavourite(this); event.stopPropagation();"></i>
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

  function fillGameScroll(scrollId, games) {
    const track = document.getElementById(scrollId);
    if (!track) return;
    const list = games.filter(isVisibleCatalogCard).slice(0, 16);
    track.querySelectorAll('.game').forEach((node) => node.remove());
    const seeMore = track.querySelector('.see-more-card');
    const html = list.map(renderGameCard).join('');
    if (seeMore) seeMore.insertAdjacentHTML('beforebegin', html);
    else track.insertAdjacentHTML('beforeend', html);
    bindPlayOverlays(track);
    if (typeof window.initializeGameVotes === 'function') {
      window.initializeGameVotes(track);
    }
  }

  function initGameScrolls() {
    const published = publishedCards();
    const trending = published.length ? published : SCROLL_GAMES;
    const action = published.length
      ? published.filter((game) => {
          const cat = window.JarcadePublished.find(game.playArgs?.[0])?.category;
          return cat === 'action' || cat === 'adventure' || cat === 'shooting';
        })
      : ACTION_GAMES;
    fillGameScroll('popularScroll', trending);
    fillGameScroll('actionScroll', action.length ? action : trending);
    fillGameScroll('newScroll', trending);
  }

  function initSpotlightAvailability() {
    const container = document.getElementById('dashSpotlight');
    if (!container || !window.JarcadeJars?.isLoaded?.()) return;
    container.querySelectorAll('.spot-card').forEach((card) => {
      const index = Number(card.dataset.spotIndex);
      const picks = container._spotlightPicks || [];
      const game = picks[index];
      const available = game && isGamePlayable({ playArgs: game.playArgs });
      card.classList.toggle('is-unavailable', !available);
    });
  }

  function initTabs() {
    const tabs = document.querySelectorAll('.dash-tab');
    const targets = {
      All: '#trending-head',
      Popular: '#trending-head',
      New: '#new',
      Action: '#action',
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        tabs.forEach((t) => t.classList.remove('is-active'));
        tab.classList.add('is-active');
        const label = tab.textContent.trim();
        const selector = targets[label];
        const el = selector ? document.querySelector(selector) : null;
        if (el) {
          el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
        }
      });
    });
  }

  function initFilterBtn() {
    const btn = document.querySelector('.dash-filter-btn');
    const headerSearch = document.getElementById('headerSearchInput');
    if (!btn || !headerSearch) return;

    btn.addEventListener('click', () => {
      headerSearch.focus();
      headerSearch.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'nearest' });
    });
  }

  function init() {
    initSpotlight();
    softReady();
    initParticles();
    initPopularNav();
    initTabs();
    initFilterBtn();
    window.setTimeout(initHeroSlideshow, 80);

    const renderGames = () => {
      initSpotlight();
      initGameScrolls();
      initSpotlightAvailability();
    };

    if (window.JarcadePublished?.load) window.JarcadePublished.load();
    if (window.JarcadeJars?.load) window.JarcadeJars.load();

    document.addEventListener('jarcade:jars-ready', renderGames);
    document.addEventListener('jarcade:published-ready', renderGames);
    renderGames();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
