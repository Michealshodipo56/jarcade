/**
 * JARCADE — shared UI: page loader, confirm dialogs, navigation
 */
(function () {
  'use strict';

  const REMEMBER_EMAIL_KEY = 'jarcadeRememberEmail';

  function injectShell() {
    if (document.getElementById('page-transition-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'page-transition-overlay';
    overlay.className = 'page-transition-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = `
      <div class="page-loader" role="status">
        <div class="page-loader__mark" aria-hidden="true">
          <img src="/images/icon.webp" width="32" height="32" alt="">
        </div>
        <p class="page-loader__brand" aria-hidden="true">Jarcade</p>
        <p class="page-loader__message">Loading…</p>
        <div class="page-loader__track" aria-hidden="true"></div>
      </div>`;
    document.body.appendChild(overlay);

    const confirm = document.createElement('div');
    confirm.id = 'confirmModal';
    confirm.className = 'confirm-modal';
    confirm.setAttribute('aria-hidden', 'true');
    confirm.innerHTML = `
      <div class="confirm-modal__backdrop" data-confirm-close></div>
      <div class="confirm-modal__panel" role="dialog" aria-modal="true" aria-labelledby="confirmModalTitle">
        <h3 class="confirm-modal__title" id="confirmModalTitle">Confirm</h3>
        <p class="confirm-modal__message" id="confirmModalMessage"></p>
        <div class="confirm-modal__actions">
          <button type="button" class="confirm-modal__btn confirm-modal__btn--ghost" data-confirm-cancel>Cancel</button>
          <button type="button" class="confirm-modal__btn confirm-modal__btn--danger" data-confirm-ok>Confirm</button>
        </div>
      </div>
    `;
    document.body.appendChild(confirm);
  }

  function showPageLoader(label) {
    injectShell();
    const overlay = document.getElementById('page-transition-overlay');
    if (!overlay) return;
    const text = overlay.querySelector('.page-loader__message');
    text.textContent = label || 'Loading…';
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');
  }

  function hidePageLoader() {
    const overlay = document.getElementById('page-transition-overlay');
    if (!overlay) return;
    overlay.classList.remove('active');
    overlay.setAttribute('aria-hidden', 'true');
  }

  function resetShellState() {
    hidePageLoader();

    // The game launcher overlay can be restored "active" from the bfcache
    // when returning from a game / external page — force it hidden.
    const gameOverlay = document.getElementById('game-loader-overlay');
    if (gameOverlay) {
      gameOverlay.classList.remove('active');
      gameOverlay.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('motion-paused', 'modal-open');

    const modal = document.getElementById('confirmModal');
    if (modal) {
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function navigateWithLoader(url, label) {
    showPageLoader(label || 'Loading…');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.location.assign(url);
      });
    });
  }

  function showConfirm(options) {
    injectShell();
    const modal = document.getElementById('confirmModal');
    const title = modal.querySelector('#confirmModalTitle');
    const message = modal.querySelector('#confirmModalMessage');
    const okBtn = modal.querySelector('[data-confirm-ok]');
    const cancelBtn = modal.querySelector('[data-confirm-cancel]');

    title.textContent = options.title || 'Are you sure?';
    message.textContent = options.message || '';
    okBtn.textContent = options.confirmText || 'Confirm';
    cancelBtn.textContent = options.cancelText || 'Cancel';
    okBtn.classList.toggle('confirm-modal__btn--danger', options.danger !== false);

    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');

    return new Promise((resolve) => {
      function cleanup(result) {
        modal.classList.remove('show');
        modal.setAttribute('aria-hidden', 'true');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        modal.querySelectorAll('[data-confirm-close]').forEach((el) => {
          el.removeEventListener('click', onCancel);
        });
        resolve(result);
      }

      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }

      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      modal.querySelectorAll('[data-confirm-close]').forEach((el) => {
        el.addEventListener('click', onCancel);
      });
    });
  }

  function rememberLoginEmail(email) {
    if (email) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
  }

  function getRememberedLoginEmail() {
    return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
  }

  function clearRememberedLoginEmail() {
    localStorage.removeItem(REMEMBER_EMAIL_KEY);
  }

  const SEARCH_HISTORY_KEY = 'jarcadeSearchHistory';

  function getSearchHistory() {
    try {
      return JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveSearchQuery(query) {
    const q = String(query || '').trim();
    if (!q) return;
    let history = getSearchHistory().filter(item => item.toLowerCase() !== q.toLowerCase());
    history.unshift(q);
    if (history.length > 8) history = history.slice(0, 8);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history));
  }

  function removeSearchQuery(query) {
    const q = String(query || '').trim().toLowerCase();
    const history = getSearchHistory().filter(item => item.toLowerCase() !== q);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history));
  }

  function clearSearchHistory() {
    localStorage.removeItem(SEARCH_HISTORY_KEY);
  }

  function injectSearchHistoryStyles() {
    if (document.getElementById('jarcade-search-history-styles')) return;
    const style = document.createElement('style');
    style.id = 'jarcade-search-history-styles';
    style.textContent = `
      .jarcade-search-history-dropdown {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        min-width: 220px;
        background: #0f172a;
        border: 1px solid rgba(56, 189, 248, 0.25);
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(0,0,0,0.5), 0 0 15px rgba(56, 189, 248, 0.15);
        z-index: 9999;
        padding: 6px 0;
        backdrop-filter: blur(12px);
        font-family: inherit;
        display: none;
      }
      .jarcade-search-history-dropdown.is-active {
        display: block;
      }
      .jarcade-search-history-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 12px;
        font-size: 0.72rem;
        font-weight: 700;
        color: #64748b;
        letter-spacing: 0.5px;
        text-transform: uppercase;
      }
      .jarcade-search-history-clear {
        background: none;
        border: none;
        color: #38bdf8;
        font-size: 0.72rem;
        cursor: pointer;
        padding: 0;
      }
      .jarcade-search-history-clear:hover {
        text-decoration: underline;
      }
      .jarcade-search-history-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        color: #e2e8f0;
        font-size: 0.85rem;
        cursor: pointer;
        transition: background 0.12s ease;
      }
      .jarcade-search-history-item:hover {
        background: rgba(56, 189, 248, 0.12);
        color: #38bdf8;
      }
      .jarcade-search-history-item-left {
        display: flex;
        align-items: center;
        gap: 8px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .jarcade-search-history-item-left i {
        color: #64748b;
        font-size: 0.8rem;
      }
      .jarcade-search-history-remove {
        background: none;
        border: none;
        color: #64748b;
        font-size: 0.75rem;
        padding: 2px 6px;
        border-radius: 4px;
        cursor: pointer;
      }
      .jarcade-search-history-remove:hover {
        color: #ef4444;
        background: rgba(239, 68, 68, 0.15);
      }
    `;
    document.head.appendChild(style);
  }

  function attachSearchHistoryUI(input) {
    if (!input || input.dataset.hasSearchHistory) return;
    input.dataset.hasSearchHistory = 'true';
    injectSearchHistoryStyles();

    const parent = input.parentElement;
    if (getComputedStyle(parent).position === 'static') {
      parent.style.position = 'relative';
    }

    const dropdown = document.createElement('div');
    dropdown.className = 'jarcade-search-history-dropdown';
    parent.appendChild(dropdown);

    function renderDropdown() {
      const history = getSearchHistory();
      const val = input.value.trim().toLowerCase();
      const filtered = val ? history.filter(item => item.toLowerCase().includes(val)) : history;

      if (filtered.length === 0) {
        dropdown.classList.remove('is-active');
        return;
      }

      dropdown.innerHTML = `
        <div class="jarcade-search-history-header">
          <span><i class="fa-solid fa-clock-rotate-left"></i> Recent Searches</span>
          <button type="button" class="jarcade-search-history-clear">Clear All</button>
        </div>
        ${filtered.map(item => `
          <div class="jarcade-search-history-item" data-query="${item.replace(/"/g, '&quot;')}">
            <div class="jarcade-search-history-item-left">
              <i class="fa-solid fa-clock-rotate-left"></i>
              <span>${item}</span>
            </div>
            <button type="button" class="jarcade-search-history-remove" title="Remove" data-remove="${item.replace(/"/g, '&quot;')}">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        `).join('')}
      `;

      dropdown.classList.add('is-active');

      dropdown.querySelector('.jarcade-search-history-clear')?.addEventListener('click', (e) => {
        e.stopPropagation();
        clearSearchHistory();
        dropdown.classList.remove('is-active');
      });

      dropdown.querySelectorAll('.jarcade-search-history-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const query = btn.dataset.remove;
          removeSearchQuery(query);
          renderDropdown();
        });
      });

      dropdown.querySelectorAll('.jarcade-search-history-item').forEach(item => {
        item.addEventListener('click', () => {
          const query = item.dataset.query;
          input.value = query;
          dropdown.classList.remove('is-active');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          if (typeof window.executeSearch === 'function') {
            window.executeSearch(query);
          }
        });
      });
    }

    input.addEventListener('focus', renderDropdown);
    input.addEventListener('input', renderDropdown);

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const val = input.value.trim();
        if (val) {
          saveSearchQuery(val);
          dropdown.classList.remove('is-active');
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (!parent.contains(e.target)) {
        dropdown.classList.remove('is-active');
      }
    });
  }

  function autoAttachAllSearchInputs() {
    const inputs = document.querySelectorAll('input[type="search"], input[id*="search"], input[class*="search"]');
    inputs.forEach(attachSearchHistoryUI);
  }

  window.JarcadeUI = {
    showPageLoader,
    hidePageLoader,
    navigateWithLoader,
    showConfirm,
    rememberLoginEmail,
    getRememberedLoginEmail,
    clearRememberedLoginEmail,
    getSearchHistory,
    saveSearchQuery,
    removeSearchQuery,
    clearSearchHistory,
    attachSearchHistoryUI,
  };

  window.addEventListener('pageshow', resetShellState);
  window.addEventListener('pagehide', hidePageLoader);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      injectShell();
      resetShellState();
      wireFavNavigation();
      wireNotifNavigation();
      wireInternalNavigation();
      autoAttachAllSearchInputs();
    });
  } else {
    injectShell();
    resetShellState();
    wireFavNavigation();
    wireNotifNavigation();
    wireInternalNavigation();
    autoAttachAllSearchInputs();
  }

  function wireFavNavigation() {
    document.addEventListener('click', (e) => {
      const fav = e.target.closest('#headerFavBtn');
      if (!fav || fav.getAttribute('aria-hidden') === 'true') return;
      e.preventDefault();
      navigateWithLoader('favourite.html', 'Opening favourites…');
    });
  }

  function wireNotifNavigation() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('#headerNotifBtn');
      if (!btn) return;
      const href = btn.getAttribute('href') || 'notifications.html';
      if (btn.tagName === 'A') {
        e.preventDefault();
      } else if (btn.tagName === 'BUTTON') {
        e.preventDefault();
      }
      if (window.location.pathname.endsWith('notifications.html')) return;
      navigateWithLoader(href, 'Opening notifications…');
    });
  }

  function wireInternalNavigation() {
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href]');
      if (!link || link.id === 'headerFavBtn' || link.id === 'headerNotifBtn' || link.target === '_blank') return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const rawHref = link.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) return;

      let url;
      try {
        url = new URL(rawHref, window.location.href);
      } catch {
        return;
      }

      if (url.origin !== window.location.origin) return;
      if (!url.pathname.endsWith('.html')) return;

      e.preventDefault();
      const label = url.pathname.includes('login') ? 'Opening login…'
        : url.pathname.includes('favourite') ? 'Opening favourites…'
        : url.pathname.includes('notifications') ? 'Opening notifications…'
        : url.pathname.includes('games') ? 'Loading games…'
        : url.pathname.includes('upload') ? 'Opening upload…'
        : url.pathname.includes('help') ? 'Opening Help Center…'
        : 'Loading…';
      navigateWithLoader(url.pathname + url.search + url.hash, label);
    });
  }
})();
