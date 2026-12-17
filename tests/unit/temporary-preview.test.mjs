import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const uploads = readFileSync(new URL('../../src/scripts/core/uploads.js', import.meta.url), 'utf8');
const player = readFileSync(new URL('../../java/bld/main-all.js', import.meta.url), 'utf8');
function helper(source, name, following) {
  const start = source.indexOf('function ' + name + '(');
  const end = source.indexOf(following, start);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
}
const ticket = '38d0f1d8-2139-41ad-a017-07c4405aec91';

function launcher() {
  const sessionStorage = new Map();
  let now = 1000;
  const api = runInNewContext(
    helper(uploads, 'stageTemporaryPreview', '  async function uninstallFromEmulator') +
    helper(player, 'readTemporaryPreview', 'function showInstalledJarFailure') +
    '({stage:stageTemporaryPreview, read:readTemporaryPreview})',
    { sessionStorage: {setItem:sessionStorage.set.bind(sessionStorage),getItem:sessionStorage.get.bind(sessionStorage)},
      Date:{now:()=>now}, crypto:{randomUUID:()=>ticket}, btoa, atob });
  return { ...api, sessionStorage, expire:()=>{now+=601000;} };
}
test('a temporary moderator preview transfers exact bytes without persistent storage', () => {
  const g = launcher();
  const bytes = Uint8Array.of(80,75,3,4,129,255);
  assert.equal(g.stage('preview.jar',bytes.buffer),ticket);
  assert.deepEqual(new Uint8Array(g.read(ticket,'preview.jar')),bytes);
  assert.throws(()=>g.read(ticket,'different.jar'), /no longer available/);
  g.expire();
  assert.throws(()=>g.read(ticket,'preview.jar'), /no longer available/);
});

test('the transfer has a hard size cap and retains only one JAR per tab', () => {
  const g = launcher();
  assert.equal(g.stage('oversized.jar',new ArrayBuffer(4*1024*1024)),'');
  assert.equal(g.sessionStorage.size,0);
  g.stage('first.jar',new ArrayBuffer(32));
  g.stage('second.jar',new ArrayBuffer(32));
  assert.equal(g.sessionStorage.size,1);
  assert.throws(()=>g.read(ticket,'first.jar'), /no longer available/);
});
