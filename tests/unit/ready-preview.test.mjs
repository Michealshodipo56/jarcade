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
