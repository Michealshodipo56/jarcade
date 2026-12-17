import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const profileSource = readFileSync(new URL('../../src/scripts/games/display-profiles.js', import.meta.url), 'utf8');
const playerSource = readFileSync(new URL('../../java/adaptive-player.js', import.meta.url), 'utf8');

function player(query, saved = {}) {
  const location = new URL('/java/main.html?' + query, 'https://jarcade.example');
  const window = { location };
  const context = { window, URLSearchParams, localStorage: { getItem: () => JSON.stringify(saved) } };
  vm.createContext(context);
  vm.runInContext(profileSource, context);
  vm.runInContext(playerSource, context);
  return window.JarcadeAdaptivePlayer;
}

test('LCD size and touch controls are independent of rotation', () => {
  const unknown = player('adaptive=1&sourceJar=new_480x800.jar&touch=0');
  assert.equal(unknown.resolve({ 'MIDlet-Touch-Support': 'true' }).mode, 'keypad');
  assert.equal(unknown.resolve().canvasSize, 'size-480x800');
  assert.equal(unknown.resolve().rotation, 0);
  const known = player('adaptive=1&sourceJar=asphalt_nitro_259440.jar');
  assert.equal(known.resolve().rotation, 270);
  const asphalt = player('adaptive=1&sourceJar=asphalt_6_adrenalin_480x800_260848.jar');
  assert.equal(asphalt.resolve().rotation, 270);
  const otherAsphalt = player('adaptive=1&sourceJar=asphalt_6_adrenalin_480x800_99999.jar');
  assert.equal(otherAsphalt.resolve().rotation, 0);
  const upright = player('adaptive=1&sourceJar=monsters_vs_aliens_239371.jar');
  assert.equal(upright.resolve().rotation, 0);
  assert.equal(upright.resolve().canvasSize, 'size-480x800');
});

test('a future JAR can use a manifest size outside the built-in profiles', () => {
  const unknown = player('adaptive=1&sourceJar=game.jar');
  const profile = unknown.resolve({
    'Nokia-MIDlet-Original-Display-Size': '176,208',
    'MIDlet-Touch-Support': 'TRUE',
  });
  assert.equal(profile.canvasSize, 'size-176x208');
  assert.equal(profile.mode, 'touch');
  assert.equal(unknown.resolve().mode, 'keypad');
  assert.equal(unknown.resolve({ 'LGE-MIDlet-TargetLCD-Width': '9999', 'LGE-MIDlet-TargetLCD-Height': '9999' }).canvasSize, 'size-240x320');
});

test('each quarter turn maps visible corners back to native pixel coordinates', () => {
  const { point, fit } = player('adaptive=1');
  const rect = { left: 10, top: 25, width: 300, height: 400 };
  const expected = [[0, 0], [0, 319], [239, 319], [239, 0]];
  for (const [index, turns] of [0, 90, 180, 270].entries()) {
    const result = point(10, 25, rect, 240, 320, turns);
    assert.deepEqual([result.x, result.y], expected[index]);
  }
  const landscape = fit(240, 320, 90, { left: 8, top: 60, width: 640, height: 600 });
  assert.equal(landscape.left, 8);
  assert.equal(landscape.top, 120);
  assert.equal(landscape.transform, 'scale(2) translate(320px, 0px) rotate(90deg)');
});

test('only verified builds get rotation and numeric directional overrides', () => {
  const avengers = player('adaptive=1&sourceJar=the_avengers_touch_480x800_259321.jar&touch=1');
  assert.equal(avengers.resolve().rotation, 270);
  assert.equal(avengers.resolve().mode, 'touch');
  assert.equal(player('adaptive=1&sourceJar=the_avengers_touch_480x800_999999.jar').resolve().rotation, 0);
  const football = player('adaptive=1&sourceJar=ultimate_street_foot_320x240_187329.jar');
  assert.deepEqual([-1,-2,-3,-4,-5,-6,-7,56].map(football.gameCode), [50,56,52,54,53,-6,-7,56]);
  assert.equal(player('adaptive=1&sourceJar=another_320x240.jar').gameCode(-2), -2);
});

test('the Ready to Publish launch can preview Avengers upright without changing player preferences', () => {
  const query = 'adaptive=1&sourceJar=the_avengers_touch_480x800_259321.jar';
  const normal = player(query, { rotation: 0 });
  const ready = player(query + '&defaultRotation=1', { rotation: 0 });
  assert.equal(normal.startingRotation(normal.resolve().rotation), 0);
  assert.equal(ready.startingRotation(ready.resolve().rotation), 270);
  assert.equal(player(query + '&defaultRotation=1', { rotation: 90 }).startingRotation(270), 270);
});

test('archive settings work without a size in the filename and overrule stale guesses once', () => {
  const query = 'adaptive=1&archiveProfile=1&sourceJar=renamed.jar&localjar=upload-test.jar&canvasSize=size-480x800&archiveRotation=270&touch=1';
  const upgraded = player(query, { rotation: 90, mode: 'keypad' });
  assert.equal(upgraded.resolve().canvasSize, 'size-480x800');
  assert.equal(upgraded.resolve().mode, 'touch');
  assert.equal(upgraded.startingRotation(upgraded.resolve().rotation), 270);
  assert.equal(player(query, { archiveProfile: 1, rotation: 90 }).startingRotation(270), 90);
  const unknown = player('adaptive=1&archiveProfile=1&localjar=upload-other.jar&sourceJar=misleading_480x800.jar');
  assert.equal(unknown.resolve().canvasSize, 'size-240x320');
  assert.equal(unknown.resolve().rotation, 0);
});

test('manual size correction applies only to installed archives and leaves the automatic choice available', () => {
  const launch = 'adaptive=1&archiveProfile=1&localjar=upload.jar&canvasSize=size-480x800';
  const chosen = player(launch, { archiveProfile: 1, canvasSize: 'size-320x240' }).resolve();
  assert.equal(chosen.canvasSize, 'size-320x240');
  assert.equal(chosen.profileSize, 'size-480x800');
  assert.equal(player(launch, { archiveProfile: 1, canvasSize: 'size-1x99999' }).resolve().canvasSize, 'size-480x800');
  assert.equal(player('adaptive=1&canvasSize=size-480x800', { archiveProfile: 1, canvasSize: 'size-320x240' }).resolve().canvasSize, 'size-480x800');
});
