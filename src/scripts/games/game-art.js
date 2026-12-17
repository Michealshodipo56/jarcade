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

  // Exact reviewed community uploads. Keep the authenticated review queue
  // separate: artwork decorates an existing card and never publishes a record.
  const uploadEditions = new Map([
    ['00e083b6-e875-4e89-a914-950d22a77ac1', 'English'],
    ['a1714697-075e-4194-8c75-e1d667102c73', 'Thai'],
  ]);
  const editionLabel = id => uploadEditions.get(id) || '';

  const publicUploadArt = new Set([
    ...uploadEditions.keys(),
    '6c794e56-c709-4924-a57d-48f4da29d6b3', // Cars: Hotshot Racing
    '573b1fe0-10ec-444d-832d-b661c47e475d', // Modern Combat 2
    'd0929417-36de-499f-9185-112b0d675008', // Modern Combat 4
    '934b4f3c-aa0e-428b-9e9d-e62662624417', // Wonder Zoo
    'efa47bcc-996d-47e7-bc93-39066e5df3dc', // Real Football 2013
  ]);

  function get(game, treatment) {
    if (!game || game.archived || !['card', 'modal'].includes(treatment)) return null;
    if (game.uploadId) {
      if (!publicUploadArt.has(game.uploadId)) return null;
      const variant = treatment === 'modal' ? 'popup' : 'card';
      return {
        src: `/images/game-art/ready/${game.uploadId}-${variant}.webp`,
        position: '50% 50%',
        theme: treatment === 'modal' ? 'alloy' : '',
      };
    }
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

  window.JarcadeGameArt = { get, editionLabel };
})();
