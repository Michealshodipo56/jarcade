/* Ready to Publish uses catalog artwork without registering review-only records. */
((root, factory) => {
  const preview = factory();
  if (typeof module === 'object' && module.exports) module.exports = preview;
  else root.JarcadeReadyPreview = preview;
})(typeof window === 'undefined' ? null : window, () => {
  'use strict';
  const icon = '/images/icon.webp';
  // Exact reviewed upload IDs, not title or filename guesses. These images
  // only decorate preview records and do not add games to the public catalog.
  const reviewedArtwork = new Set([
    '6c794e56-c709-4924-a57d-48f4da29d6b3', // Cars: Hotshot Racing
    '573b1fe0-10ec-444d-832d-b661c47e475d', // Modern Combat 2
    'd0929417-36de-499f-9185-112b0d675008', // Modern Combat 4
    '934b4f3c-aa0e-428b-9e9d-e62662624417', // Wonder Zoo
    'efa47bcc-996d-47e7-bc93-39066e5df3dc', // Real Football 2013
  ]);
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
    const reviewed = game.status === 'ready' && (!game.source || game.source === 'upload') &&
      reviewedArtwork.has(game.id) && (treatment === 'card' || treatment === 'modal');
    if (reviewed) {
      const variant = treatment === 'modal' ? 'popup' : 'card';
      return {
        src: `/images/game-art/ready/${game.id}-${variant}.webp`,
        fallback,
        custom: true,
        theme: treatment === 'modal' ? 'java-upload' : '',
      };
    }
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
