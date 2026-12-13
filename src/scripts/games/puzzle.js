/* ============================================================
   JARCADE — Sliding Puzzle (15-puzzle)
   Right panel of login.html
   ============================================================ */

(function () {
  'use strict';

  /* ── Constants ──────────────────────────────────────────── */
  const GRID = 4;           // 4×4 grid
  const TOTAL = GRID * GRID; // 16 tiles (15 numbered + 1 empty)
  const EMPTY_ID = 0;       // tile value 0 = the blank slot
  const ANIM_MS = 220;      // fallback when transitionend is unavailable

  /* ── State ──────────────────────────────────────────────── */
  // `board` is a flat array of 16 values [0..15].
  // 0 = empty slot; 1-15 = tile IDs (1 = top-left of solved image).
  let board = [];
  let isAnimating = false;
  let isSolved = false;

  /* ── DOM refs ───────────────────────────────────────────── */
  const grid        = document.getElementById('puzzleGrid');
  const panel       = document.getElementById('puzzlePanel');
  const winOverlay  = document.getElementById('puzzleWinOverlay');
  const shuffleBtn  = document.getElementById('puzzleShuffleBtn');
  const winBtn      = document.getElementById('puzzleWinShuffle');

  if (!grid) return;
  const puzzle = document.getElementById('authPuzzle');
  const smallScreen = matchMedia('(max-width: 830px)');
  if (puzzle) {
    puzzle.open = !smallScreen.matches;
    smallScreen.addEventListener('change', (event) => { puzzle.open = !event.matches; });
  }

  /* ══════════════════════════════════════════════════════════
     SOLVABILITY
     A 15-puzzle shuffle is solvable iff:
       • (inversions even)  AND  (blank on even row from bottom: 2 or 4)
       • (inversions odd)   AND  (blank on odd row from bottom: 1 or 3)
     Row from bottom is 1-indexed (bottom row = row 1).
  ══════════════════════════════════════════════════════════ */
  function countInversions(arr) {
    let inv = 0;
    const tiles = arr.filter(v => v !== EMPTY_ID);
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        if (tiles[i] > tiles[j]) inv++;
      }
    }
    return inv;
  }

  function isSolvable(arr) {
    const inv = countInversions(arr);
    const emptyIdx = arr.indexOf(EMPTY_ID);
    const emptyRow = Math.floor(emptyIdx / GRID);           // 0-indexed from top
    const rowFromBottom = GRID - emptyRow;                  // 1-indexed from bottom

    // For even-width grid (4): solvable when:
    //   blank on odd row from bottom  →  inversions must be even
    //   blank on even row from bottom →  inversions must be odd
    if (rowFromBottom % 2 === 1) return inv % 2 === 0;     // odd row from bottom
    return inv % 2 === 1;                                   // even row from bottom
  }

  /* ── Fisher-Yates shuffle ─────────────────────────────── */
  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* ── Generate a guaranteed-solvable shuffle ─────────────── */
  function generateSolvableBoard() {
    let arr;
    do {
      arr = Array.from({ length: TOTAL }, (_, i) => i); // [0,1,...,15]
      shuffleArray(arr);
    } while (!isSolvable(arr) || isSolvedState(arr));
    return arr;
  }

  /* ── Check solved state ─────────────────────────────────── */
  function isSolvedState(arr) {
    // Solved: [1,2,...,15,0]
    for (let i = 0; i < TOTAL - 1; i++) {
      if (arr[i] !== i + 1) return false;
    }
    return arr[TOTAL - 1] === EMPTY_ID;
  }

  /* ══════════════════════════════════════════════════════════
     RENDERING
  ══════════════════════════════════════════════════════════ */

  /**
   * Returns the CSS background-position for a tile value.
   * Tile value 1 = top-left corner of the image (col 0, row 0).
   * Value n occupies column (n-1)%4, row floor((n-1)/4).
   *
   * With background-size: 400% 400%, each step is 100/3 ≈ 33.333%.
   */
  function bgPosition(tileValue) {
    const col = (tileValue - 1) % GRID;
    const row = Math.floor((tileValue - 1) / GRID);
    // 0 → 0%, 1 → 33.333%, 2 → 66.666%, 3 → 100%
    const pctX = col === 0 ? 0 : (col / (GRID - 1)) * 100;
    const pctY = row === 0 ? 0 : (row / (GRID - 1)) * 100;
    return `${pctX.toFixed(4)}% ${pctY.toFixed(4)}%`;
  }

  /* Build / re-build the tile DOM elements */
  function renderBoard() {
    grid.innerHTML = '';
    board.forEach((tileValue, idx) => {
      const tile = document.createElement(tileValue === EMPTY_ID ? 'div' : 'button');
      tile.classList.add('puzzle-tile');
      tile.dataset.idx = idx;
      tile.dataset.val = tileValue;

      if (tileValue === EMPTY_ID) {
        tile.classList.add('is-empty');
        tile.setAttribute('aria-hidden', 'true');
      } else {
        tile.style.backgroundPosition = bgPosition(tileValue);
        tile.type = 'button';
        tile.setAttribute('aria-label', `Tile ${tileValue}`);
        tile.setAttribute('aria-disabled', String(!isAdjacent(idx, board.indexOf(EMPTY_ID))));
        tile.addEventListener('click', onTileClick);
      }

      grid.appendChild(tile);
    });
  }

  /* ══════════════════════════════════════════════════════════
     INTERACTION
  ══════════════════════════════════════════════════════════ */

  function onTileClick() {
    if (isAnimating || isSolved) return;

    const clickedIdx = parseInt(this.dataset.idx, 10);
    const emptyIdx   = board.indexOf(EMPTY_ID);

    if (!isAdjacent(clickedIdx, emptyIdx)) return; // not adjacent → ignore

    animateSlide(clickedIdx, emptyIdx);
  }

  /* Are two flat-array indices directly adjacent (not diagonal)? */
  function isAdjacent(idxA, idxB) {
    const rowA = Math.floor(idxA / GRID), colA = idxA % GRID;
    const rowB = Math.floor(idxB / GRID), colB = idxB % GRID;
    const dr = Math.abs(rowA - rowB);
    const dc = Math.abs(colA - colB);
    return (dr + dc) === 1; // exactly 1 step apart
  }

  /* ══════════════════════════════════════════════════════════
     ANIMATION — translate tile into empty slot using CSS transform
  ══════════════════════════════════════════════════════════ */
  function animateSlide(tileIdx, emptyIdx) {
    isAnimating = true;

    const tileEl  = grid.children[tileIdx];
    const emptyEl = grid.children[emptyIdx];

    /* Measure pixel positions to compute translate vector */
    const tileRect  = tileEl.getBoundingClientRect();
    const emptyRect = emptyEl.getBoundingClientRect();
    const dx = emptyRect.left - tileRect.left;
    const dy = emptyRect.top  - tileRect.top;

    /* Slide tile visually to empty slot position */
    tileEl.classList.add('is-moving');
    tileEl.style.transform = `translate(${dx}px, ${dy}px)`;

    const restoreFocus = document.activeElement === tileEl;
    let timer;
    function finish() {
      clearTimeout(timer);
      tileEl.removeEventListener('transitionend', finish);
      [board[tileIdx], board[emptyIdx]] = [board[emptyIdx], board[tileIdx]];
      renderBoard();
      isAnimating = false;
      if (restoreFocus) grid.children[emptyIdx]?.focus({ preventScroll: true });
      if (isSolvedState(board)) onWin();
    }

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else {
      tileEl.addEventListener('transitionend', finish, { once: true });
      timer = setTimeout(finish, ANIM_MS);
    }
  }

  /* ══════════════════════════════════════════════════════════
     WIN STATE
  ══════════════════════════════════════════════════════════ */
  function onWin() {
    isSolved = true;

    // Brief delay so the last tile settles visually
    setTimeout(() => {
      winOverlay.classList.add('is-visible');
      winOverlay.setAttribute('aria-hidden', 'false');
      panel.classList.add('puzzle-solved');
    }, 120);
  }

  function hideWin() {
    winOverlay.classList.remove('is-visible');
    winOverlay.setAttribute('aria-hidden', 'true');
    panel.classList.remove('puzzle-solved');
    isSolved = false;
  }

  /* ══════════════════════════════════════════════════════════
     SHUFFLE / RESET
  ══════════════════════════════════════════════════════════ */
  function doShuffle() {
    hideWin();
    board = generateSolvableBoard();
    renderBoard();
  }

  /* ── Wire up buttons ─────────────────────────────────────── */
  shuffleBtn.addEventListener('click', doShuffle);
  winBtn.addEventListener('click', doShuffle);

  /* ── Initial load ────────────────────────────────────────── */
  doShuffle();

}());
