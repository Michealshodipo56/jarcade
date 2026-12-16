/* The build registers each artwork treatment separately. */
(() => {
  'use strict';

  const optIns = {
    card: new Set(window.JARCADE_GAME_ART?.card || []),
    modal: new Set(window.JARCADE_GAME_ART?.modal || []),
    thumbnails: new Set(window.JARCADE_GAME_ART?.thumbnails || []),
  };

  // These originals have no higher-fidelity source. Show their actual bytes
  // as compact icons rather than enlarging them to cover the whole panel.
  const compactIcons = new Map([
    ['god_of_war_betraya_360x640_139543', { src: 'thumbnails/god_of_war_betraya_360x640_139543.png', theme: 'ember' }],
    ['iron_man_3_258791', { src: 'thumbnails/iron_man_3_258791.png', theme: 'alloy' }],
    ['the_amazing_spider_m_261162', { src: 'thumbnails/the_amazing_spider-m_261162.png', theme: 'midnight' }],
  ]);

  function get(game, treatment) {
    if (!game || game.uploadId || game.archived || !['card', 'modal'].includes(treatment)) return null;
    const jar = game.jar || (Array.isArray(game.playArgs) ? game.playArgs[0] : '');
    const id = window.JarcadePublished?.find?.(jar)?.id || game.id;
    if (typeof id !== 'string' || id.toLowerCase() === 'nova_3_261193') return null;
    const compactIcon = compactIcons.get(id);
    if (treatment === 'modal' && compactIcon) return compactIcon;
    if (!optIns[treatment].has(id)) return null;
    const exactTitleArt = id === 'asphalt_6_adrenalin_480x800_260848' || id === 'gangstar_3_miami_vi_260740';
    let revision = '';
    if (exactTitleArt) revision = '?v=java-edition-1';
    else if (treatment === 'card') {
      if (id === 'shrek_forever_after_258802') revision = '?v=java-title-1';
      else if (compactIcon) revision = '?v=art-refinement-1';
    }
    return {
      src: `images/game-art/${id}-${treatment}.webp${revision}`,
      thumbnail: treatment === 'card' && optIns.thumbnails.has(id) ? `images/game-art/${id}-card-480.webp${exactTitleArt ? revision : ''}` : '',
      position: '50% 50%',
    };
  }

  window.JarcadeGameArt = { get };
})();
