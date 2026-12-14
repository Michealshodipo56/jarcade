import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildGameArtManifest } from '../../scripts/game-art-manifest.mjs';

const script = readFileSync(new URL('../../src/scripts/games/game-art.js', import.meta.url), 'utf8');
const getLookup = (manifest, published = {}) => {
  const window = {
    JARCADE_GAME_ART: manifest,
    JarcadePublished: { find: (jar) => published[jar] },
  };
  runInNewContext(script, { window });
  return window.JarcadeGameArt.get;
};

test('a known title gets independent card and modal assets, preserving manifest ID casing', () => {
  const get = getLookup({ card: ['Diamond_Rush'], modal: ['Diamond_Rush'] });
  assert.equal(get({ id: 'Diamond_Rush' }, 'card').src, 'images/game-art/Diamond_Rush-card.webp');
  assert.equal(get({ id: 'Diamond_Rush' }, 'modal').src, 'images/game-art/Diamond_Rush-modal.webp');
});

test('saved titles can resolve by JAR, without matching a different title by display name', () => {
  const get = getLookup({ card: ['Diamond_Rush'] }, { 'Diamond_Rush.jar': { id: 'Diamond_Rush' } });
  assert.equal(get({ playArgs: ['Diamond_Rush.jar'] }, 'card').src, 'images/game-art/Diamond_Rush-card.webp');
  assert.equal(get({ name: 'Diamond Rush', jar: 'other.jar' }, 'card'), null);
});

test('untouched, archived and user-uploaded titles keep their previous artwork', () => {
  const get = getLookup({ card: ['Diamond_Rush'], modal: ['Diamond_Rush'] });
  assert.equal(get({ id: 'unknown' }, 'card'), null);
  assert.equal(get({ id: 'Diamond_Rush', archived: true }, 'card'), null);
  assert.equal(get({ id: 'Diamond_Rush', uploadId: 'example' }, 'modal'), null);
  assert.equal(get({ id: 'Diamond_Rush' }, 'unrecognized'), null);
});

test('either treatment may be released without changing the other artwork', () => {
  const get = getLookup({ card: ['Diamond_Rush'], modal: ['asphalt_nitro_259440'] });
  assert.equal(get({ id: 'Diamond_Rush' }, 'card').src, 'images/game-art/Diamond_Rush-card.webp');
  assert.equal(get({ id: 'Diamond_Rush' }, 'modal'), null);
  assert.equal(get({ id: 'asphalt_nitro_259440' }, 'card'), null);
  assert.equal(get({ id: 'asphalt_nitro_259440' }, 'modal').src, 'images/game-art/asphalt_nitro_259440-modal.webp');
});

test('build only registers known published IDs, with exact casing, and protects Nova', () => {
  const entries = ['Diamond_Rush', 'asphalt_nitro_259440', 'nova_3_261193'].map(id => ({ id }));
  const files = [
    'Diamond_Rush-card.webp', 'asphalt_nitro_259440-modal.webp', 'nova_3_261193-card.webp',
    'nova_3_261193-modal.webp', 'unlisted-card.webp', 'diamond_rush-modal.webp', 'Diamond_Rush-other.webp',
  ];
  assert.deepEqual(buildGameArtManifest(files, entries), {
    card: ['Diamond_Rush'],
    modal: ['asphalt_nitro_259440'],
  });
  const get = getLookup({ card: ['nova_3_261193'], modal: ['nova_3_261193'] });
  assert.equal(get({ id: 'nova_3_261193' }, 'card'), null);
  assert.equal(get({ id: 'nova_3_261193' }, 'modal'), null);
});

test('three titles use unchanged original thumbnails and revised card URLs', () => {
  const originals = {
    god_of_war_betraya_360x640_139543: 'god_of_war_betraya_360x640_139543',
    iron_man_3_258791: 'iron_man_3_258791',
    the_amazing_spider_m_261162: 'the_amazing_spider-m_261162',
  };
  const titles = Object.keys(originals);
  const get = getLookup({ card: [...titles, 'Diamond_Rush'], modal: [] });
  for (const [id, filename] of Object.entries(originals)) {
    const art = get({ id }, 'modal');
    assert.equal(art.src, `thumbnails/${filename}.png`);
    assert.ok(art.theme);
    assert.equal(get({ id }, 'card').src, `images/game-art/${id}-card.webp?v=art-refinement-1`);
  }
  assert.equal(get({ id: 'Diamond_Rush' }, 'card').src, 'images/game-art/Diamond_Rush-card.webp');
  assert.equal(get({ id: 'Diamond_Rush' }, 'modal'), null);
  assert.equal(get({ id: 'nova_3_261193' }, 'modal'), null);
  const stale = getLookup({ modal: titles });
  assert.equal(stale({ id: titles[0] }, 'modal').src, `thumbnails/${originals[titles[0]]}.png`);
});
