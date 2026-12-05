/**
 * JARCADE — premium loader
 */
(function () {
  'use strict';

  const LOADER_MARKUP = `
    <div class="jarcade-loader-container" aria-hidden="true">
      <div class="jarcade-loader-ring"></div>
      <div class="jarcade-loader-ring-inner"></div>
      <div class="jarcade-loader-icon">
        <i class="fa-solid fa-gamepad"></i>
      </div>
    </div>
  `;

  function loaderWithLabel(label, labelClass) {
    const cls = labelClass || 'jarcade-loader-label';
    const text = label ? `<span class="${cls}">${label}</span>` : '';
    return `${LOADER_MARKUP}${text}`;
  }

  function hydrateLoaders() {
    document.querySelectorAll('[data-jarcade-ghost-loader]').forEach((el) => {
      const label = el.dataset.label || 'Loading…';
      const labelClass = el.dataset.labelClass || 'loader-label';
      el.innerHTML = loaderWithLabel(label, labelClass);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hydrateLoaders);
  } else {
    hydrateLoaders();
  }

  // Preserve the old API name for compatibility
  window.JarcadeGhostLoader = {
    markup: LOADER_MARKUP,
    withLabel: loaderWithLabel,
  };
})();
