import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const window = { JARCADE_GAME_ART: { card: ['other-game'], modal: [] } };
vm.runInNewContext(await readFile(new URL('../../src/scripts/games/game-art.js', import.meta.url), 'utf8'), { window });
const { get } = window.JarcadeGameArt;
const ids = [
  '6c794e56-c709-4924-a57d-48f4da29d6b3',
  '573b1fe0-10ec-444d-832d-b661c47e475d',
  'd0929417-36de-499f-9185-112b0d675008',
  '934b4f3c-aa0e-428b-9e9d-e62662624417',
  'efa47bcc-996d-47e7-bc93-39066e5df3dc',
];
test('five exact community records have distinct cards and modal images', async () => {
  for (const uploadId of ids) {
    const card = get({ uploadId }, 'card');
    const modal = get({ uploadId }, 'modal');
    assert.equal(card.src, `/images/game-art/ready/${uploadId}-card.webp`);
    assert.equal(modal.src, `/images/game-art/ready/${uploadId}-popup.webp`);
    for (const path of [card.src, modal.src]) await access(new URL('../..' + path, import.meta.url));
  }
});
test('queued, archived and similarly named editions do not get overrides', () => {
  assert.equal(get({ uploadId: '827f1a40-1f2a-4d6f-ba24-8645fdedd23a' }, 'card'), null);
  assert.equal(get({ uploadId: 'another-edition', name: 'Wonder Zoo' }, 'modal'), null);
  assert.equal(get({ uploadId: ids[0], archived: true }, 'card'), null);
  assert.equal(get({ id: 'other-game' }, 'card').src, 'images/game-art/other-game-card.webp');
});
