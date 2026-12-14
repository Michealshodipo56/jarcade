import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const cacheSource = readFileSync(new URL('../../java/libs/compiled-method-cache.js', import.meta.url), 'utf8');

test('cache operations wait for IndexedDB to open and for their requests to finish', async () => {
  const openRequest = {};
  const requests = [];
  const context = { config: { version: 'test' }, console, performance,
    localStorage: { getItem: () => 'test' },
    indexedDB: { open: () => openRequest },
  };
  vm.createContext(context);
  vm.runInContext(cacheSource, context);
  let finished = false;
  const clearing = context.CompiledMethodCache.clear().then(() => { finished = true; });
  await Promise.resolve();
  assert.equal(requests.length, 0);
  openRequest.result = { transaction: () => ({ objectStore: () => ({
    clear: () => { const request = {}; requests.push(request); return request; },
    getAll: () => { const request = { result: [] }; queueMicrotask(() => request.onsuccess()); return request; },
  }) }) };
  openRequest.onsuccess();
  await Promise.resolve();
  assert.equal(requests.length, 1);
  assert.equal(finished, false);
  requests[0].onsuccess();
  await clearing;
  assert.equal(finished, true);
});

test('database errors reject clearing without a premature transaction access', async () => {
  const request = {};
  const context = { config: {}, console, performance, indexedDB: { open: () => request } };
  vm.createContext(context);
  vm.runInContext(cacheSource, context);
  const clearing = context.CompiledMethodCache.clear();
  request.error = { name: 'Unavailable' };
  request.onerror();
  await assert.rejects(clearing, error => error === 'Unavailable');
});

test('emulator startup waits for cache clearing; a cache failure still permits startup', async () => {
  const source = readFileSync(new URL('../../java/bld/main-all.js', import.meta.url), 'utf8');
  const from = source.indexOf('window.onload = function() {');
  const until = source.indexOf('  document.getElementById("deleteDatabases")', from);
  const onload = source.slice(from, until) + '};';
  for (const fail of [false, true]) {
    let finishCache;
    let starts = 0;
    const context = { window: {}, console: { log() {}, warn() {}, error() {} },
      CompiledMethodCache: { clear: () => new Promise((resolve, reject) => { finishCache = fail ? reject : resolve; }) },
      loadingPromises: [Promise.resolve()], start: () => { starts++; },
    };
    vm.createContext(context);
    vm.runInContext(onload, context);
    context.window.onload();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(starts, 0);
    finishCache(fail ? new Error('Cache unavailable') : undefined);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(starts, 1);
  }
});
