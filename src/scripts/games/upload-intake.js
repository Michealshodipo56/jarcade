/* Infer upload fields from Java ME metadata without inventing gameplay. */
(() => {
  'use strict';
  function suggest(manifest, filename, registry, profiles, platform) {
    const tags = new Map(Object.entries(manifest || {}).map(([k,v]) => [k.toLowerCase(),String(v).trim()]));
    const compact = (value, max) => {
      const v = String(value || '').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim();
      return v.length > max ? v.slice(0,max).replace(/[\uD800-\uDBFF]$/, '').trim() : v;
    };
    const known = registry?.find?.(filename);
    const displayName = compact(tags.get('midlet-name') || tags.get('midlet-1')?.split(',')[0] || known?.name
      || filename.replace(/\.jar$/i,'').replace(/[_-]+/g,' ').replace(/\b\d{3,4}\s*x\s*\d{3,4}\b/ig,'').trim(),60);
    const vendor = compact(tags.get('midlet-vendor'),80);
    const description = compact(tags.get('midlet-description') || tags.get('nokia-midlet-description')
      || known?.desc || (vendor ? 'A Java ME game. Listed vendor: ' + vendor + '.' : 'A Java ME game.'),160);
    const categoryRaw = String(tags.get('midlet-category') || tags.get('nokia-midlet-category') || tags.get('category') || known?.category || '').toLowerCase();
    const categoryRules = [
      ['racing', /rac(e|er|ing)|asphalt|rally|drag racing/], ['sports', /sport|football|soccer|basketball|tennis|cricket|skate/],
      ['puzzle', /puzzle|sudoku|tetris|match.?3|mahjong/], ['shooting', /shoot|shooter|sniper/],
      ['strategy', /strateg|tower defense|tactics/], ['rpg', /rpg|role.play/], ['horror', /horror|scary/],
      ['adventure', /adventure|quest/], ['simulation', /simulation|simulator|management/],
      ['action', /action|fighting|combat/], ['arcade', /arcade/], ['casual', /casual|solitaire|bingo/],
    ];
    const category = categoryRules.find(([,re]) => re.test(categoryRaw))?.[0]
      || categoryRules.find(([,re]) => re.test(displayName.toLowerCase()))?.[0] || 'general';
    const sizePattern = /^\s*(\d{2,4})\s*[x,]\s*(\d{2,4})\s*$/i;
    function checkedSize(value) {
      const m=String(value || '').match(sizePattern);
      if (!m || m.slice(1).some(x=>Number(x)<64 || Number(x)>2048)) return '';
      return Number(m[1])+'x'+Number(m[2]);
    }
    const width=tags.get('lge-midlet-targetlcd-width'), height=tags.get('lge-midlet-targetlcd-height');
    const declared=checkedSize(tags.get('nokia-midlet-original-display-size')) ||
      checkedSize(width && height ? width+'x'+height : '') ||
      checkedSize(tags.get('nokia-midlet-target-display-size'));
    const size=declared || checkedSize(profiles?.parseSize?.(known?.canvasSize, filename));
    const resolved=profiles?.resolve?.({jar:filename, platform, canvasSize:size?'size-'+size:''});
    const canvasSize=resolved?.overridden && /^size-\d+x\d+$/.test(resolved.canvasSize)
      ? resolved.canvasSize : size ? 'size-'+size : '';
    const flag=String(tags.get('midlet-touch-support') || '').toLowerCase();
    const touch=/^(true|1|yes)$/.test(flag) ? true : /^(false|0|no)$/.test(flag) ? false
      : typeof known?.touch==='boolean' ? known.touch : null;
    return { name:displayName, description, category, canvasSize, touch,
      sizeSource:resolved?.overridden?'Known game build':declared?'Game metadata':size?'Estimated from filename or catalog':'Auto · verify in the player',
      playable: !!tags.get('midlet-1')?.match(/,\s*[\w$]+(?:\.[\w$]+)*\s*$/),
    };
  }
  window.JarcadeUploadIntake = { suggest };
})();
