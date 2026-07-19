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
      count: '1.2K',
      tone: 'cyan',
      playArgs: ['godofwar2.jar', 'GOWMIDlet', 'size-240x320'],
    },
    {
      title: 'Gangstar Rio',
      img: 'https://upload.wikimedia.org/wikipedia/en/7/75/Gangstar_Rio_City_of_Saints.png',
      count: '850',
      tone: 'sky',
      playArgs: ['gangstar_rio_320x240.jar', 'GloftGRIO', 'size-320x240', 'gangstar_rio_city_touch_480x800.jar', 'GloftGRIO', 'size-480x800'],
    },
    {
      title: 'Batman',
      img: 'https://townsquare.media/site/442/files/2012/05/tdk-poster-1.jpg?w=780&q=75',
      count: '2.1K',
      tone: 'cyan',
      playArgs: ['batmannoki_8Qi8Psx7.jar', 'GloftTDKM', 'size-240x320'],
    },
    {
      title: 'PES 2020',
      img: 'images/game5.jpg',
      count: '1.4K',
      tone: 'teal',
      playArgs: ['pes2020.jar', 'a', 'size-240x320'],
    },
    {
      title: 'Asphalt 6',
      img: 'images/game6.jpg',
      count: '5.5K',
      tone: 'gold',
      playArgs: ['Asphalt6.jar', 'GloftASP6', 'size-320x240'],
    },
    {
      title: 'Black Myth',
      img: 'https://upload.wikimedia.org/wikipedia/en/c/c5/Black_Myth_Wukong_cover_art.jpg',
      count: '980',
      tone: 'teal',
      playArgs: ['wukong.jar', 'CMIDlet', 'size-240x320'],
    },
    {
      title: 'Call of Duty 2',
      img: 'images/game10.jpg',
      count: '4.1K',
      tone: 'sky',
      playArgs: ['call_of_duty_2_240x320-9173.jar', 'CODII', 'size-240x320'],
    },
    {
      title: 'GTA Mobile',
      img: 'java/img/gta.png',
      count: '1.6K',
      tone: 'gold',
      playArgs: ['gta.jar', 'SaintsRow2', 'size-240x320'],
    },
    {
      title: 'Gangstar Vegas',
      img: 'images/game2.png',
      count: '720',
      tone: 'sky',
      playArgs: ['gangstar_rio_320x240.jar', 'GloftGRIO', 'size-320x240'],
    },
    {
      title: 'Arcade Hit',
      img: 'images/game7.jpg',
      count: '640',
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
    if (typeof window.openChoiceModal === 'function') {
      window.openChoiceModal(...game.playArgs);
    }
  }

  function renderSpotlightCard(game, index) {
    const tone = game.tone || TONES[index % TONES.length];
    return `
      <article class="spot-card" data-tone="${tone}" data-spot-index="${index}">
        <div class="spot-top">
          <h3 class="spot-title">${game.title}</h3>
          <span class="spot-count"><i class="fa-solid fa-user"></i> ${game.count}</span>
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

  function initSpotlight() {
    const container = document.getElementById('dashSpotlight');
    if (!container) return;

    const picks = shuffle(SPOTLIGHT_POOL).slice(0, 4);
    container.innerHTML = picks.map(renderSpotlightCard).join('');

    container.addEventListener('click', (e) => {
      const card = e.target.closest('.spot-card');
      if (!card) return;
      const index = Number(card.dataset.spotIndex);
      const game = picks[index];
      if (game) playSpotlightGame(game);
    });
  }

  function initParticles() {
    const canvas = document.getElementById('dashParticleCanvas');
    if (!canvas || prefersReduced) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    const count = isCoarse ? 36 : 64;
    const particles = [];

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function spawn(p, fromTop) {
      p.x = Math.random() * w;
      p.y = fromTop ? Math.random() * h : h + Math.random() * 40;
      p.r = Math.random() * 1.7 + 0.35;
      p.vx = (Math.random() - 0.5) * 0.22;
      p.vy = -(Math.random() * 0.32 + 0.06);
      p.alpha = Math.random() * 0.4 + 0.12;
      p.warm = Math.random() > 0.68;
      p.twinkle = Math.random() * Math.PI * 2;
    }

    for (let i = 0; i < count; i++) {
      const p = {};
      spawn(p, true);
      particles.push(p);
    }

    function tick() {
      raf = requestAnimationFrame(tick);
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.twinkle += 0.028;

        if (p.y < -10 || p.x < -20 || p.x > w + 20) spawn(p, false);

        const a = p.alpha * (0.65 + 0.35 * Math.sin(p.twinkle));
        ctx.beginPath();
        ctx.fillStyle = p.warm
          ? `rgba(255, 204, 0, ${a})`
          : `rgba(125, 211, 252, ${a})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        if (p.r > 1.15) {
          ctx.beginPath();
          ctx.fillStyle = p.warm
            ? `rgba(255, 204, 0, ${a * 0.22})`
            : `rgba(56, 189, 248, ${a * 0.26})`;
          ctx.arc(p.x, p.y, p.r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    raf = requestAnimationFrame(tick);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        raf = requestAnimationFrame(tick);
      }
    });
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
      count: '1.2K',
      play: "openChoiceModal('godofwar2.jar', 'GOWMIDlet', 'size-240x320')",
    },
    {
      name: 'Gangstar Rio',
      desc: 'Explore the city of Rio de Janeiro in this open-world crime adventure.',
      img: 'https://upload.wikimedia.org/wikipedia/en/7/75/Gangstar_Rio_City_of_Saints.png',
      count: '850',
      play: "openChoiceModal('gangstar_rio_320x240.jar', 'GloftGRIO', 'size-320x240', 'gangstar_rio_city_touch_480x800.jar', 'GloftGRIO', 'size-480x800')",
    },
    {
      name: 'Batman: The Dark Knight',
      desc: 'Become the Caped Crusader and save Gotham from the Joker.',
      img: 'https://townsquare.media/site/442/files/2012/05/tdk-poster-1.jpg?w=780&q=75',
      count: '2.1K',
      play: "openChoiceModal('batmannoki_8Qi8Psx7.jar', 'GloftTDKM', 'size-240x320')",
    },
    {
      name: 'PES 2020',
      desc: 'Experience realistic soccer gameplay and controls in PES mobile.',
      img: 'images/game5.jpg',
      count: '1.4K',
      play: "openChoiceModal('pes2020.jar', 'a', 'size-240x320')",
    },
    {
      name: 'Asphalt 6: Adrenaline',
      desc: 'The ultimate racing game for mobile returns with more speed!',
      img: 'images/game6.jpg',
      count: '5.5K',
      play: "openChoiceModal('Asphalt6.jar', 'GloftASP6', 'size-320x240')",
    },
    {
      name: 'Black Myth: Wukong',
      desc: 'Retro 8-bit action adventure inspired by the legendary Sun Wukong.',
      img: 'images/game8.png',
      count: '980',
      play: "openChoiceModal('wukong.jar', 'CMIDlet', 'size-240x320')",
    },
    {
      name: 'Call of Duty 2',
      desc: 'Intense WWII shooter adapted for classic mobile devices.',
      img: 'images/game10.jpg',
      count: '4.1K',
      play: "openChoiceModal('call_of_duty_2_240x320-9173.jar', 'CODII', 'size-240x320')",
    },
    {
      name: 'The Avengers Mobile',
      desc: "Play as Earth's mightiest heroes and stop Loki's invasion.",
      img: 'https://upload.wikimedia.org/wikipedia/en/8/8a/The_Avengers_%282012_film%29_poster.jpg',
      count: '3.2K',
      play: "openChoiceModal('the_avengers_touch_480x800_259321.jar', 'GloftAVEN', 'size-480x800')",
    },
    {
      name: 'Thor: The Dark World',
      desc: 'Wield Mjolnir as Thor and battle across the Nine Realms.',
      img: 'https://m.media-amazon.com/images/I/91e-uBynkTL._AC_UF894,1000_QL80_.jpg',
      count: '1.8K',
      play: "openChoiceModal('thor_the_dark_world_320x240_253099.jar', 'GloftTR2M', 'size-320x240', 'thor_the_dark_world_480x800_touch_192928.jar', 'GloftTR2M', 'size-480x800')",
    },
    {
      name: 'Super Bomberman',
      desc: 'Plant bombs strategically to clear blocks and blow up enemies.',
      img: 'https://upload.wikimedia.org/wikipedia/en/b/be/Super_Bomberman_box_front.jpg',
      count: '940',
      play: "openChoiceModal('super_bomberman_240x320-117069.jar', 'SB', 'size-240x320')",
    },
    {
      name: 'Mafia Driver: NY',
      desc: 'Test your precision driving and parking skills in the city.',
      img: 'https://m.media-amazon.com/images/I/81xU+cQ65QL._AC_UF1000,1000_QL80_.jpg',
      count: '810',
      play: "openChoiceModal('xiii.jar', 'ParkingGameMidlet', 'size-240x320')",
    },
    {
      name: "Scarlotti's Mafia War",
      desc: 'Rise through the ranks of the underworld in this gritty action game.',
      img: 'https://ps2media.ign.com/ps2/image/object/757/757154/MafiaWarsScarlotti.jpg',
      count: '640',
      play: "openChoiceModal('scarlottis_mafia_war_240x320_157342.jar', 'Family', 'size-240x320')",
    },
    {
      name: 'GTA 5 Mobile (SR2)',
      desc: 'Explore massive open streets, hijack cars and complete missions.',
      img: 'java/img/gta.png',
      count: '1.6K',
      play: "openChoiceModal('gta.jar', 'SaintsRow2', 'size-240x320')",
    },
    {
      name: 'Gangstar Vegas',
      desc: 'Build your empire in the neon-soaked streets of Vegas.',
      img: 'images/game2.png',
      count: '720',
      play: "openChoiceModal('gangstar_rio_320x240.jar', 'GloftGRIO', 'size-320x240')",
    },
    {
      name: 'Arcade Classic',
      desc: 'Pure nostalgic action from the golden age of Java gaming.',
      img: 'images/game7.jpg',
      count: '1.1K',
      play: "openChoiceModal('pes2020.jar', 'a', 'size-240x320')",
    },
  ];

  const ACTION_GAMES = [
    SCROLL_GAMES[6],  // COD2
    SCROLL_GAMES[7],  // Avengers
    SCROLL_GAMES[8],  // Thor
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
    SCROLL_GAMES[14], // Arcade Classic
  ];

  function escapeAttr(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;');
  }

  function renderGameCard(game) {
    const name = escapeAttr(game.name);
    const desc = escapeAttr(game.desc);
    const img = escapeAttr(game.img);
    const count = escapeAttr(game.count);
    return `
      <div class="game">
        <div class="game-img-div">
          <img loading="lazy" src="${img}" alt="${name}">
          <div onclick="${game.play}" class="play-overlay">
            <i class="fa-solid fa-gamepad"></i>
          </div>
          <div class="card-rating" onclick="incrementVote(this); event.stopPropagation();">
            <i class="fa-regular fa-star"></i>
            <span class="count">${count}</span>
          </div>
        </div>
        <div class="game-text">
          <div class="name">${name}</div>
          ${desc}
          <div class="star">
            <div class="stars-group">
              <i class="fa-solid fa-star" style="color: #ffcc00;"></i>
              <i class="fa-solid fa-star" style="color: #ffcc00;"></i>
              <i class="fa-solid fa-star" style="color: #ffcc00;"></i>
              <i class="fa-solid fa-star" style="color: #ffcc00;"></i>
              <i class="fa-solid fa-star" style="color: #ffcc00;"></i>
            </div>
            <i class="fa-regular fa-heart favourite-icon" onclick="toggleFavourite(this); event.stopPropagation();"></i>
          </div>
        </div>
      </div>`;
  }

  function fillGameScroll(scrollId, games) {
    const track = document.getElementById(scrollId);
    if (!track) return;
    const list = games.slice(0, 15);
    track.querySelectorAll('.game').forEach((node) => node.remove());
    const seeMore = track.querySelector('.see-more-card');
    const html = list.map(renderGameCard).join('');
    if (seeMore) seeMore.insertAdjacentHTML('beforebegin', html);
    else track.insertAdjacentHTML('beforeend', html);
  }

  function initGameScrolls() {
    fillGameScroll('popularScroll', SCROLL_GAMES);
    fillGameScroll('actionScroll', ACTION_GAMES);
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
    initGameScrolls();
    softReady();
    initParticles();
    initPopularNav();
    initTabs();
    initFilterBtn();
    window.setTimeout(initHeroSlideshow, 80);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
