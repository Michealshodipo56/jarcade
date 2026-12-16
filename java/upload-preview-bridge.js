(() => {
  'use strict';
  if (window.parent === window || new URLSearchParams(window.location.search).get('uploadPreview') !== '1') return;
  document.addEventListener('click', event => {
    if (!event.target.closest?.('#playerExit, [data-preview-exit]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.parent.postMessage({ type: 'jarcade:upload-preview-close' }, window.location.origin);
  }, true);
})();
