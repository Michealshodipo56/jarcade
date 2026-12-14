import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../../java/bld/main-all.js', import.meta.url), 'utf8');
const start = source.indexOf('var jars = [];');
const end = source.indexOf('var mobileInfo;', start);
const jarConfiguration = source.slice(start, end);

function jarRequests(jars) {
  const context = { config: { jars } };
  vm.runInNewContext(jarConfiguration, context);
  return Array.from(context.jars);
}

test('downloaded JAR blob and HTTPS URLs each produce a single request', () => {
  const urls = [
    'blob:https://jarcade.example/90d00dfa-09ed-4fac-914d-9587c6576521',
    'https://storage.example:8443/game.jar?token=signed:value',
  ];
  for (const url of urls) {
    assert.deepEqual(jarRequests(url), [url]);
  }
});

test('bundled JAR paths and legacy relative lists still work', () => {
  assert.deepEqual(jarRequests('jar/game.jar'), ['jar/game.jar']);
  assert.deepEqual(jarRequests('jar/game.jar:jar/lib.jar'), ['jar/game.jar', 'jar/lib.jar']);
  assert.deepEqual(jarRequests(undefined), []);
});

test('startup opens the cached JAR in the player and falls back to the bundled path on a miss', async () => {
  const start = source.indexOf('  function registerStartupJar(');
  const end = source.indexOf('\n}\n\nfunction processJAD', start);
  const key = 'games/desktop/game.jar';
  const fallback = 'jar/game.jar';

  for (const cached of [true, false]) {
    const buffer = new ArrayBuffer(8);
    const requests = [];
    const loaded = [];
    const context = {
      config: { cachedJarKey: key },
      jars: [fallback],
      loadingPromises: [],
      JarcadeGameCache: {
        get: async value => {
          assert.equal(value, key);
          return cached ? { arrayBuffer: async () => buffer } : null;
        },
      },
      load: async url => {
        requests.push(url);
        return buffer;
      },
      JARStore: {
        addBuiltIn: (name, data) => loaded.push([name, data]),
      },
      hideDownloadScreen() {},
      setTimeout,
    };
    vm.runInNewContext(source.slice(start, end), context);
    await Promise.all(context.loadingPromises);
    assert.deepEqual(requests, cached ? [] : [fallback]);
    assert.deepEqual(loaded, [[cached ? key : fallback, buffer]]);
  }
});
