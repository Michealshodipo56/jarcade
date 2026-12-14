/* Ready to Publish uses catalog artwork without registering review-only records. */
((root, factory) => {
  const preview = factory();
  if (typeof module === 'object' && module.exports) module.exports = preview;
  else root.JarcadeReadyPreview = preview;
})(typeof window === 'undefined' ? null : window, () => {
  'use strict';
  const icon = '/images/icon.webp';
  const safeImage = value => {
    if (typeof value !== 'string') return '';
    if (/^data:image\/(?:png|jpeg|webp|gif);base64,[\da-z+/=]+$/i.test(value)) return value;
    if (/^https:\/\//i.test(value)) return value;
    const local = value.match(/^\/?((?:images|thumbnails)\/[a-z0-9][a-z0-9_/ .()%-]*\.(?:png|jpe?g|webp|gif)(?:\?[a-z0-9_=&%-]+)?)$/i);
    if (local && !local[1].split('?')[0].split('/').includes('..')) return '/' + local[1];
    return '';
  };

  function artwork(game, treatment, catalogArt, resolveStorage) {
    const fromRegistry = game.source === 'Registry' ? catalogArt?.(game, treatment) : null;
    const original = game.thumbnail || game.cover || game.thumb || '';
    const fallback = safeImage(original) ||
      (/^\/api\//.test(original) ? safeImage(resolveStorage?.(original)) : '') || icon;
    const art = safeImage(fromRegistry?.src) || fallback;
    return { src: art, fallback, custom: art !== fallback, theme: fromRegistry?.theme || '' };
  }

  // Match the shipped player's key matrix without loading public launcher logic.
  function controlHints(platform) {
    if (platform === 'mobile') return [
      ['D-pad', 'Move / navigate'], ['OK button', 'Confirm / select'], ['L button', 'Left soft key'],
      ['R button', 'Right soft key'], ['Drag L / R', 'Reposition soft keys'], ['Tap screen', 'Interact with touch games'],
    ];
    if (platform === 'desktop') return [
      ['↑ ↓ ← →', 'Move / navigate'], ['Enter / OK', 'Confirm / select'], ['Backspace', 'Go back / cancel'],
      ['1 – 9', 'Numeric keypad input'], ['0 / * / #', 'Special keys'], ['L key', 'Left soft key (menu)'],
      ['R key', 'Right soft key (back)'], ['Mouse', 'Tap and swipe (touch games)'],
    ];
    return [];
  }

  return { artwork, icon, controlHints };
});
