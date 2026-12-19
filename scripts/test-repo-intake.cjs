const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { webcrypto: crypto, createHash } = require('node:crypto');
const jar = fs.readFileSync('admin/test-jars/gangstar-rio-qa.jar');
const entry = { id: 'gangstar-rio-qa', name: 'Gangstar Rio: City of Saints (QA)',
  jar: '/admin/test-jars/gangstar-rio-qa.jar', canvasSize: '480x800', touch: true,
  sha256: '9aa511267ad7dc4e7683e1dca317725b72b75a128d0a3fe562415345be493acf' };
const source = fs.readFileSync('admin/repo-intake.js', 'utf8');

function fixture({ files = [entry], data = jar, uploads = [], error } = {}) {
  const window = {}, receipts = new Map(), imports = [];
  const localStorage = {
    getItem: key => receipts.get(key), setItem: (key, value) => receipts.set(key, value),
    removeItem: key => receipts.delete(key),
  };
  vm.runInNewContext(source, {
    window, localStorage, File, TextEncoder, AbortSignal, crypto, Uint8Array,
    fetch: async path => path.endsWith('.json') ? Response.json({ version: 1, games: files }) : new Response(data),
    navigator: { locks: { request: (_, work) => work() } },
  });
  const execute = () => window.JarcadeRepoIntake.sync({
    canImport: () => true, uploading: () => {},
    listUploads: async () => ({ games: uploads }),
    importJar: async (record, file) => {
      imports.push([record, file]);
      if (error) throw new Error(error);
      uploads.push({ fileName: file.name, status: 'pending' });
    },
  });
  return { execute, imports };
}

test('verified exact archive is handed to regular upload once', async () => {
  const f = fixture();
  assert.equal((await f.execute()).imported, 1);
  assert.equal((await f.execute()).imported, 0);
  const [[record, file]] = f.imports;
  assert.equal(record.canvasSize, 'size-480x800');
  assert.equal(file.name, 'repo-' + entry.sha256 + '.jar');
  assert.equal(createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex'), entry.sha256);
});

test('existing server record in any moderation status skips reupload', async () => {
  const f = fixture({ uploads: [{ fileName: 'repo-' + entry.sha256 + '.jar', status: 'ready' }] });
  assert.equal((await f.execute()).imported, 0);
  assert.equal(f.imports.length, 0);
});

test('rejects mismatched checksums and duplicate hashes before submission', async () => {
  const mismatch = fixture({ data: 'different bytes' });
  assert.match((await mismatch.execute()).failed[0], /checksum/);
  assert.equal(mismatch.imports.length, 0);
  const duplicates = fixture({ files: [entry, { ...entry, id: 'another-name' }] });
  await assert.rejects(duplicates.execute(), /duplicate/);
  assert.equal(duplicates.imports.length, 0);
});

test('does not silently retry an uncertain upload', async () => {
  const f = fixture({ error: 'Could not confirm the upload.' });
  assert.equal((await f.execute()).imported, 0);
  assert.match((await f.execute()).failed[0], /not confirmed/);
  assert.equal(f.imports.length, 1);
});

test('verified QA archive retains its touch and orientation when played as a regular upload', async () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync('src/scripts/games/upload-playback.js', 'utf8'), { window, crypto, Uint8Array });
  const profile = await window.JarcadeUploadPlayback.detect(jar, {}, () => { throw new Error('not called'); });
  assert.equal(profile.fingerprint, entry.sha256);
  assert.equal(profile.sizeKey, '480x800');
  assert.equal(profile.rotation, 270);
  assert.equal(profile.touch, true);
});
