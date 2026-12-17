import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const preview = require('../../admin/ready-preview.js');

test('paused catalog retests use separate card and modal artwork without altering the catalog record', () => {
  const game = Object.freeze({ id: 'shrek_forever_after_258802', source: 'Registry', status: 'paused', thumb: 'thumbnails/shrek_forever_after_258802.png' });
  const registry = ({ id }, kind) => ({ src: `images/game-art/${id}-${kind}.webp` });
  assert.deepEqual(preview.artwork(game, 'card', registry), {
    src: '/images/game-art/shrek_forever_after_258802-card.webp',
    fallback: '/thumbnails/shrek_forever_after_258802.png',
    custom: true, theme: '',
  });
  assert.equal(preview.artwork(game, 'modal', registry).src, '/images/game-art/shrek_forever_after_258802-modal.webp');
  assert.equal(game.status, 'paused');
});

test('staged uploads use a thumbnail fallback but never enter the shared artwork lookup', () => {
  const staged = { id: 'pending-uuid', source: 'upload', status: 'ready', thumbnail: '/api/storage/thumbnail/pending-uuid' };
  const registry = () => { throw new Error('Review-only upload leaked into the static registry'); };
  const resolveStorage = path => 'https://storage.example.invalid' + path;
  assert.equal(preview.artwork(staged, 'modal', registry, resolveStorage).src,
    'https://storage.example.invalid/api/storage/thumbnail/pending-uuid');
  assert.equal(preview.artwork({ ...staged, thumbnail: '' }, 'card', registry).src, '/images/icon.webp');
});

test('rejects arbitrary protocols and paths but keeps compact icon themes', () => {
  assert.equal(preview.artwork({ thumbnail: 'javascript:alert(1)' }, 'card').src, '/images/icon.webp');
  assert.equal(preview.artwork({ thumbnail: 'images/../not-art.png' }, 'card').src, '/images/icon.webp');
  const game = { source: 'Registry', thumb: 'thumbnails/god.png' };
  assert.deepEqual(preview.artwork(game, 'modal', () => ({ src: 'thumbnails/god.png', theme: 'ember' })),
    { src: '/thumbnails/god.png', fallback: '/thumbnails/god.png', custom: false, theme: 'ember' });
});

test('preview hints match the chosen desktop or mobile player inputs', () => {
  const desktop = preview.controlHints('desktop');
  const mobile = preview.controlHints('mobile');
  assert.ok(desktop.some(([key]) => key === 'Enter / OK'));
  assert.ok(desktop.some(([key]) => key === 'Backspace'));
  assert.ok(mobile.some(([key]) => key === 'D-pad'));
  assert.ok(mobile.some(([key]) => key === 'Drag L / R'));
  assert.ok(!mobile.some(([key]) => key === 'Backspace'));
  assert.deepEqual(preview.controlHints('unknown'), []);
});

test('the reviewed uploads use separate card and authentic icon files', () => {
  const ids = [
    '827f1a40-1f2a-4d6f-ba24-8645fdedd23a',
    'd22bcd7a-8671-43e5-8edb-d3036ab5ebcf',
    'c589a0a8-e1b3-4135-9389-026e58d7ef95',
    '6c794e56-c709-4924-a57d-48f4da29d6b3',
    '573b1fe0-10ec-444d-832d-b661c47e475d',
    'd0929417-36de-499f-9185-112b0d675008',
    '934b4f3c-aa0e-428b-9e9d-e62662624417',
    'efa47bcc-996d-47e7-bc93-39066e5df3dc',
  ];
  for (const id of ids) {
    const game = { id, status: 'ready', thumbnail: '/thumbnails/original.png' };
    const art = preview.artwork(game, 'card');
    assert.equal(art.src, `/images/game-art/ready/${id}-card.webp`);
    assert.equal(art.fallback, '/thumbnails/original.png');
    const popup = preview.artwork(game, 'modal');
    assert.equal(popup.src, `/images/game-art/ready/${id}-popup.webp`);
    assert.equal(popup.theme, 'java-upload');
    assert.equal(preview.artwork({...game, status:'pending'}, 'modal').src, '/thumbnails/original.png');
  }
});

test('filename-generated dimensions never appear in the ready or test display title', () => {
  const game = Object.freeze({ name:'Wonder Zoo (480x800)', fileName:'Wonder Zoo (480x800).jar' });
  assert.equal(preview.displayTitle(game), 'Wonder Zoo');
  assert.equal(game.fileName, 'Wonder Zoo (480x800).jar');
  assert.equal(preview.displayTitle({name:'Another Game 240 × 320',fileName:'Another Game 240 × 320.jar'}), 'Another Game');
  assert.equal(preview.displayTitle({name:'An intentional title (480x800)',fileName:'another-file.jar'}), 'An intentional title (480x800)');
  assert.equal(preview.displayTitle({source:'Registry',name:'Catalog game (480x800)'}), 'Catalog game (480x800)');
});

test('the two replaced catalog assets have a fresh URL and use compact original popup icons', () => {
  const registry = ({ id }, kind) => ({ src: `images/game-art/${id}-${kind}.webp` });
  for (const id of ['prince_of_persia_cl_320x240_187377','call_of_duty_4_mode_352x416_189148']) {
    const game = {source:'Registry',id};
    assert.equal(preview.artwork(game,'card',registry).src,`/images/game-art/${id}-card.webp?v=java-original-2`);
    assert.equal(preview.artwork(game,'modal',registry).theme,'java-upload');
  }
});
