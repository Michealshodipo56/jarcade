import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

function profiles(search = '') {
  const window = { location: { search, pathname: '/java/main.html' } };
  vm.runInNewContext(readFileSync(new URL('../../src/scripts/games/display-profiles.js', import.meta.url), 'utf8'), {
    window, URL, URLSearchParams,
  });
  return window.JarcadeDisplayProfiles;
}

for (const jar of ['art_of_war_2_global_260793.jar', 'monsters_vs_aliens_239371.jar']) {
  for (const platform of ['desktop', 'mobile']) {
    test(`${jar} stays upright on ${platform}, including cached blob launches`, () => {
      const api = profiles('?sourceJar=' + jar);
      const params = new URLSearchParams('rotate=270&canvasSize=size-480x800');
      api.applyLaunchParams(params, { jar: 'blob:https://jarcade.vercel.app/cached-game', platform });
      assert.equal(params.get('canvasSize'), 'size-480x800');
      assert.equal(params.has('rotate'), false);
      assert.equal(api.resolve({ jar, platform }).overridden, true);
    });
  }
}

test('other builds and existing landscape games keep their rotation', () => {
  const api = profiles();
  for (const platform of ['desktop', 'mobile']) {
    for (const jar of ['art_of_war_2_global_other.jar', 'monsters_vs_aliens_other.jar', 'nova_3_261193.jar']) {
      assert.equal(api.resolve({ jar, canvasSize: 'size-480x800', platform }).rotate, 270);
    }
  }
});
