const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const adaptive = fs.readFileSync('java/adaptive-player.js', 'utf8');
const playback = fs.readFileSync('src/scripts/games/upload-playback.js', 'utf8');
const exact = '7c1c1d5ee9bfceb583586649e7a5e26c83d0850fe0d0404ba1e13c3c4e7d3f29';
function player(fingerprint, values, extra = {}) {
  const query = new URLSearchParams({
    localjar: 'untitled.jar', adaptive: '1', archiveProfile: '1',
    archiveFingerprint: fingerprint, canvasSize: 'size-240x320', touch: '0', ...extra,
  });
  const window = { location: { search: '?' + query }, JarcadeDisplayProfiles: {
    parseSize: value => typeof value === 'string' ? value.replace(/^size-/, '') : '',
  } };
  const sandbox = { window, URLSearchParams, localStorage: { getItem: key => values[key] } };
  vm.runInNewContext(playback, sandbox);
  vm.runInNewContext(adaptive, sandbox);
  return window.JarcadeAdaptivePlayer;
}

test('known archive fixes stale launch settings and ignores legacy overrides', () => {
  const previous = JSON.stringify({ archiveProfile: 1, canvasSize: 'size-240x320', rotation: 0, mode: 'keypad' });
  const p = player(exact, { ['jarcade:adaptive-player:sha256:' + exact]: previous }, { archiveRotation: '0' });
  const profile = p.resolve();
  assert.equal(profile.canvasSize, 'size-480x800');
  assert.equal(profile.mode, 'touch');
  assert.equal(p.startingRotation(profile.rotation), 270);
  const display = p.fit(480, 800, 270, { left: 8, top: 60, width: 394, height: 720 });
  assert.equal(display.left, 8);
  assert.match(display.transform, /rotate\(270deg\)$/);
});

test('new manual overrides still work after a corrected default', () => {
  const latest = JSON.stringify({ archiveProfile: 1, canvasSize: 'size-800x480', rotation: 0 });
  const p = player(exact, { ['jarcade:adaptive-player:sha256:' + exact + ':verified-480x800-270-true']: latest });
  const profile = p.resolve();
  assert.equal(profile.canvasSize, 'size-800x480');
  assert.equal(p.startingRotation(profile.rotation), 0);
});

test('unknown builds keep their normal settings and manual overrides', () => {
  const unknown = '1'.repeat(64);
  const previous = JSON.stringify({ archiveProfile: 1, canvasSize: 'size-320x240', rotation: 90 });
  const p = player(unknown, { ['jarcade:adaptive-player:sha256:' + unknown]: previous });
  assert.equal(p.resolve().canvasSize, 'size-320x240');
  assert.equal(p.startingRotation(p.resolve().rotation), 90);
});
