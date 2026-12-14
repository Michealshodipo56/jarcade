/* The build registers each artwork treatment separately. */
(() => {
  'use strict';

  const optIns = {
    card: new Set(window.JARCADE_GAME_ART?.card || []),
    modal: new Set(window.JARCADE_GAME_ART?.modal || []),
  };

  function get(game, treatment) {
    if (!game || game.uploadId || game.archived || !['card', 'modal'].includes(treatment)) return null;
    const jar = game.jar || (Array.isArray(game.playArgs) ? game.playArgs[0] : '');
    const id = window.JarcadePublished?.find?.(jar)?.id || game.id;
    if (typeof id !== 'string' || id.toLowerCase() === 'nova_3_261193' || !optIns[treatment].has(id)) return null;
    return {
      src: `images/game-art/${id}-${treatment}.webp`,
      position: '50% 50%',
    };
  }

  window.JarcadeGameArt = { get };
})();
