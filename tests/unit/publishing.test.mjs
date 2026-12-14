import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const window = {};
vm.runInNewContext(readFileSync(new URL('../../admin/publishing.js', import.meta.url), 'utf8'), { window });
const { publishSelection } = window.JarcadePublishing;
const plain = value => JSON.parse(JSON.stringify(value));

test('publishes only selected uploads and catalog retests through the correct APIs', async () => {
  const calls = [];
  const selected = [{ id: 'upload-1', source: 'upload' }, { id: 'registry-1', source: 'catalog' }, { id: 'listing-1', source: 'catalog' }];
  const result = await publishSelection({ selected,
    publishUploads: async ids => { calls.push(['uploads', ...ids]); return { published: ids }; },
    publishCatalog: async id => { calls.push(['catalog', id]); return {}; },
  });
  assert.deepEqual(plain(calls), [['uploads', 'upload-1'], ['catalog', 'registry-1'], ['catalog', 'listing-1']]);
  assert.deepEqual(plain(result.published), selected);
  assert.equal(result.failed.length, 0);
});

test('catalog-only selection never calls the upload publishing endpoint', async () => {
  const result = await publishSelection({ selected: [{ id: 'registry-1', source: 'catalog' }],
    publishUploads: () => assert.fail('Unexpected upload request'),
    publishCatalog: async () => ({}),
  });
  assert.equal(result.published.length, 1);
});

test('partial failures stay retryable while remaining games publish', async () => {
  let active = false;
  const result = await publishSelection({
    selected: [{ id: 'upload-1', source: 'upload' }, { id: 'upload-2', source: 'upload' }, { id: 'stale', source: 'catalog' }, { id: 'ready', source: 'catalog' }],
    publishUploads: async () => ({ published: ['upload-1'], failed: ['upload-2'], notificationFailed: ['upload-1'] }),
    publishCatalog: async id => {
      assert.equal(active, false, 'Catalog policy transitions must be sequential');
      active = true;
      await Promise.resolve();
      active = false;
      if (id === 'stale') throw new Error('Game status changed');
      return { emailFailed: 2 };
    },
  });
  assert.deepEqual(plain(result.published.map(item => item.id)), ['upload-1', 'ready']);
  assert.deepEqual(plain(result.failed.map(item => item.id)), ['upload-2', 'stale']);
  assert.equal(result.notificationFailed, 3);
});

test('an upload API failure does not prevent selected catalog games from publishing', async () => {
  const result = await publishSelection({ selected: [{ id: 'upload-1', source: 'upload' }, { id: 'registry-1', source: 'catalog' }],
    publishUploads: async () => { throw new Error('Upload service unavailable'); },
    publishCatalog: async () => ({}),
  });
  assert.equal(result.failed[0].error, 'Upload service unavailable');
  assert.equal(result.published[0].id, 'registry-1');
});

test('rejects invalid selections before sending any publishing request', async () => {
  for (const selected of [[], Array.from({ length: 101 }, (_, id) => ({ id: String(id), source: 'upload' })), [{ id: 'game', source: 'unknown' }]]) {
    await assert.rejects(publishSelection({ selected,
      publishUploads: () => assert.fail('Unexpected request'),
      publishCatalog: () => assert.fail('Unexpected request'),
    }));
  }
});
