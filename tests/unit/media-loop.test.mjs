import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../../java/bld/main-all.js', import.meta.url), 'utf8');
const name = 'com/sun/mmedia/DirectMIDI.nSetLoopCount.(II)V';
const start = source.indexOf('Native[' + JSON.stringify(name) + '] = function');
assert.ok(start >= 0);
const end = source.indexOf('\n};', start);
assert.ok(end > start);
const handler = source.slice(start, end + 3);
function setLoop(player, count, midimode = 2) {
  const Native = {};
  vm.runInNewContext(handler, { Native, midimode, getPlayer: () => player });
  Native[name](0, 1, count);
}

test('loop configuration is safe before audio decode and on closed handles', () => {
  assert.doesNotThrow(() => setLoop(null, -1));
  assert.doesNotThrow(() => setLoop({ getMediaFormat: () => 'wav', tinysynth: null }, -1));
  assert.doesNotThrow(() => setLoop({ getMediaFormat: () => 'amr' }, -1));
  assert.doesNotThrow(() => setLoop({ getMediaFormat: () => 'mid' }, -1, 3));
});
test('MIDI and HTML audio still loop in their supported modes', () => {
  let loops;
  setLoop({ getMediaFormat: () => 'mid', tinysynth: { setLoop: count => { loops = count; } } }, 3);
  assert.equal(loops, 3);
  const audio = {};
  setLoop({ getMediaFormat: () => 'mid', audio }, -1, 3);
  assert.equal(audio.loop, true);
  setLoop({ getMediaFormat: () => 'mid', audio }, 1, 3);
  assert.equal(audio.loop, false);
});
