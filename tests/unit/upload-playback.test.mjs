import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../../src/scripts/games/upload-playback.js', import.meta.url), 'utf8');
const encoder = new TextEncoder();

async function analyze(manifest, digest, classes = {}) {
  const window = {};
  const crypto = digest ? { subtle: { digest: async () => Buffer.from(digest, 'hex') } } : webcrypto;
  vm.runInNewContext(source, { window, crypto, TextDecoder, Uint8Array, DataView, Buffer });
  const directory = { 'META-INF/MANIFEST.MF': encoder.encode(manifest), ...classes };
  for (const entry of Object.values(directory)) entry.uncompressed_len = entry.byteLength;
  return window.JarcadeUploadPlayback.detect(encoder.encode('test archive'), directory, async entry => entry);
}

test('verified bytes win, without a filename, over misleading manifest metadata', async () => {
  const r = await analyze('MIDlet-Touch-Support: false\nMIDlet-1: Cars, /icon.png, Game', '3db6f95968de65d0cc61ab3a67d9979dfef4f8af9cfcdc59c5723aab9231bdd3');
  assert.deepEqual([r.sizeKey, r.rotation, r.touch], ['480x800', 270, true]);
});

test('manifest dimensions and touch are independent; 480x800 does not imply a quarter turn', async () => {
  const r = await analyze('MIDlet-1: A title, /icon.png, example.Game\r\nnoKia-midlet-original-display-size: 480, 800\r\nMIDlet-Touch-Support: false');
  assert.deepEqual([r.sizeKey, r.rotation, r.touch, r.midlet], ['480x800', null, false, 'example.Game']);
});

test('missing or invalid metadata and a fake class are not treated as verified touch or size', async () => {
  const r = await analyze('MIDlet-1: Name, /icon.png, Game\nMIDlet-Screen-Size: 1x99999', null,
    { 'Game.class': encoder.encode('pointerPressed pointerDragged pointerReleased') });
  assert.deepEqual([r.sizeKey, r.rotation, r.touch], ['', null, null]);
});
