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

test('real handset metadata variants are detected without filename guesses or implied rotation', async () => {
  const examples = [
    ['SEMC-Screen-Size: 800,480', '800x480'],
    ['LGE-MIDlet-Width: 480\nLGE-MIDlet-Height: 800', '480x800'],
    ['LGE-TargetLCD-Width: 240\nLGE-TargetLCD-Height: 400', '240x400'],
    ['MF-screen-width: 240\nMF-screen-height: 320', '240x320'],
  ];
  for (const [fields, expected] of examples) {
    const r = await analyze('MIDlet-1: A, /i.png, Game\n' + fields);
    assert.equal(r.sizeKey, expected);
    assert.equal(r.rotation, null);
  }
  const r = await analyze('MIDlet-Screen-Mode: Landscape\nTouchScreen: true');
  assert.equal(r.orientation, 'landscape');
  assert.equal(r.touch, true);
  assert.equal(r.sizeKey, '');
});

test('the two reproduced uploads select the measured fit by exact content', async () => {
  for (const hash of [
    '97a20fda7b3df3d85d5b73f93b4933eaf688f59ecc3a8772d7b4354ee20fa148',
    '9c16b7275d66cf5b1c148a2aea04c7b9dbcc1b77e52e8d6e3482f7c0f746d8c0',
  ]) {
    const r = await analyze('', hash);
    assert.deepEqual([r.sizeKey, r.rotation, r.touch, r.fingerprint], ['480x800', 270, true, hash]);
  }
});

test('a real WVGA Graphics.setClip signature estimates landscape without inventing rotation', async () => {
  const utf = text => {
    const bytes = Buffer.from(text);
    return Buffer.concat([Buffer.from([1, bytes.length >> 8, bytes.length & 255]), bytes]);
  };
  const clip = (w, h) => Buffer.from([3,3,17,w>>8,w&255,17,h>>8,h&255,182,0,6]);
  const synthetic = (...clips) => {
    const code = Buffer.concat([...clips, Buffer.from([177])]);
    return Buffer.concat([
      Buffer.from('cafebabe000000340008','hex'),
      utf('javax/microedition/lcdui/Graphics'),
      Buffer.from([7,0,1]), utf('setClip'), utf('(IIII)V'),
      Buffer.from([12,0,3,0,4,10,0,2,0,5]), utf('Code'),
      Buffer.alloc(10), Buffer.from([0,1,0,0,0,3,0,4,0,1,0,7]),
      Buffer.of(0,0,0,code.length+12,0,8,0,2,0,0,0,code.length),
      code, Buffer.alloc(4),
    ]);
  };
  const manifest = 'MIDlet-1: Name, /i.png, Game';
  const repeated = Array.from({length: 5}, () => clip(800,480));
  const inferred = await analyze(manifest, null, { 'Game.class': synthetic(...repeated, clip(240,320)) });
  assert.deepEqual([inferred.sizeKey, inferred.estimated, inferred.rotation], ['800x480', true, null]);
  const ambiguous = await analyze(manifest, null, { 'Game.class': synthetic(...repeated, ...Array.from({length:4}, () => clip(480,800))) });
  assert.equal(ambiguous.sizeKey, '');
  const pair = Buffer.from([17,3,32,17,1,224,87,87]); // 800, 480, pop, pop
  const rotated = await analyze(manifest, null, { 'Game.class': synthetic(clip(480,800), ...Array(15).fill(pair)) });
  assert.deepEqual([rotated.sizeKey, rotated.estimated, rotated.rotation], ['480x800',true,null]);
  const pixelsOnly = await analyze(manifest, null, { 'Game.class': synthetic(...Array(15).fill(pair)) });
  assert.equal(pixelsOnly.sizeKey, '');
  const declared = await analyze(manifest + '\nMIDlet-Screen-Size: 480x800', null, { 'Game.class': synthetic(...repeated) });
  assert.deepEqual([declared.sizeKey, declared.estimated], ['480x800', false]);
});

test('verified WVGA builds keep their separate native and rotated canvases', async () => {
  for (const [hash,size,angle] of [
    ['54c8413e22bb1fe547ab77b670fcf05b2bb81617c89014a2d0ad5c5a63f3decb','800x480',0],
    ['6e0afe6104a629568aa5f41f8bfd19217143e9573c2beb56143da2db8d25a116','480x800',270],
  ]) {
    const r = await analyze('MIDlet-1: A title, /i.png, Game', hash);
    assert.deepEqual([r.sizeKey,r.rotation], [size,angle]);
  }
});
