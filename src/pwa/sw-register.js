/**
 * JARCADE — sw-register.js
 * Automatic Service Worker registration and network offline status management.
 */

(function () {
  'use strict';

  // 1. Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      // Determine correct relative path to sw.js depending on whether we are in /admin or root
      const isSubdir = window.location.pathname.includes('/admin/') || window.location.pathname.includes('/java/');
      const swPath = isSubdir ? '../sw.js' : './sw.js';
      const scopePath = isSubdir ? '../' : './';

      navigator.serviceWorker
        .register(swPath, { scope: scopePath })
        .then((reg) => {
          console.log('[SW] Service Worker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.warn('[SW] Service Worker registration failed:', err);
        });
    });
  }

  // 2. Offline Status Banner UI & Management
  function injectOfflineStyles() {
    if (document.getElementById('jarcade-offline-styles')) return;
    const style = document.createElement('style');
    style.id = 'jarcade-offline-styles';
    style.textContent = `
      .jarcade-offline-banner {
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%) translateY(100px);
        background: rgba(15, 23, 42, 0.95);
        border: 1px solid rgba(56, 189, 248, 0.4);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6), 0 0 15px rgba(56, 189, 248, 0.2);
        color: #f8fafc;
        padding: 10px 20px;
        border-radius: 9999px;
        font-family: 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 0.85rem;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 10px;
        z-index: 999999;
        transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.35s ease;
        opacity: 0;
        pointer-events: none;
        backdrop-filter: blur(12px);
      }
      .jarcade-offline-banner.is-visible {
        transform: translateX(-50%) translateY(0);
        opacity: 1;
        pointer-events: auto;
      }
      .jarcade-offline-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: #f59e0b;
        box-shadow: 0 0 10px #f59e0b;
        animation: jarcadePulse 2s infinite;
      }
      .jarcade-offline-banner.is-online .jarcade-offline-dot {
        background-color: #10b981;
        box-shadow: 0 0 10px #10b981;
      }
      @keyframes jarcadePulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.4; }
      }
    `;
    document.head.appendChild(style);
  }

  function getOfflineBanner() {
    let banner = document.getElementById('jarcadeOfflineBanner');
    if (!banner) {
      injectOfflineStyles();
      banner = document.createElement('div');
      banner.id = 'jarcadeOfflineBanner';
      banner.className = 'jarcade-offline-banner';
      banner.innerHTML = `
        <span class="jarcade-offline-dot"></span>
        <span id="jarcadeOfflineText">Offline Mode — Played games are available offline</span>
      `;
      document.body.appendChild(banner);
    }
    return banner;
  }

  function updateNetworkStatus() {
    const banner = getOfflineBanner();
    const text = document.getElementById('jarcadeOfflineText');

    if (!navigator.onLine) {
      banner.classList.remove('is-online');
      banner.classList.add('is-visible');
      if (text) text.textContent = '⚡ Offline Mode — Played games are ready offline';
    } else {
      // Temporarily show green "Back online" toast, then hide
      if (banner.classList.contains('is-visible')) {
        banner.classList.add('is-online');
        if (text) text.textContent = '✓ Back online';
        setTimeout(() => {
          banner.classList.remove('is-visible');
        }, 3000);
      }
    }
  }

  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      if (!navigator.onLine) updateNetworkStatus();
    });
  } else {
    if (!navigator.onLine) updateNetworkStatus();
  }

  window.JarcadeOffline = {
    isOffline: () => !navigator.onLine,
    updateNetworkStatus,
  };
})();
