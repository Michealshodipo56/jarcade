import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import '../admin/test-zip.js';

const { inspect, extract } = globalThis.JarcadeTestZip;
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createZip(entries) {
  const local = [], central = [];
  let offset = 0;
  for (const { path, contents, method = 0, crc = crc32(contents), declared = contents.length } of entries) {
    const name = Buffer.from(path);
    const data = method === 8 ? deflateRawSync(contents) : contents;
    const header = Buffer.alloc(30), directory = Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50, 0);
    directory.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(method, 8); directory.writeUInt16LE(method, 10);
    header.writeUInt32LE(crc, 14); directory.writeUInt32LE(crc, 16);
    header.writeUInt32LE(data.length, 18); directory.writeUInt32LE(data.length, 20);
    header.writeUInt32LE(declared, 22); directory.writeUInt32LE(declared, 24);
    header.writeUInt16LE(name.length, 26); directory.writeUInt16LE(name.length, 28);
    directory.writeUInt32LE(offset, 42);
    local.push(header, name, data); central.push(directory, name);
    offset += header.length + name.length + data.length;
  }
  const tail = Buffer.alloc(22);
  tail.writeUInt32LE(0x06054b50, 0);
  tail.writeUInt16LE(entries.length, 8); tail.writeUInt16LE(entries.length, 10);
  tail.writeUInt32LE(central.reduce((sum, buf) => sum + buf.length, 0), 12);
  tail.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, tail]);
}

const jar = createZip([{ path: 'META-INF/MANIFEST.MF', contents: Buffer.from('MIDlet-Name: Fixture\n') }]);
const archive = (entries) => new File([createZip(entries)], 'test.zip');

test('stored and deflated members extract the same bytes and digest; ignores notes', async () => {
  const zip = archive([{ path: 'folder/one.jar', contents: jar },
    { path: 'other.jar', contents: jar, method: 8 }, { path: 'sources.tsv', contents: Buffer.from('notes') }]);
  const batch = await inspect(zip);
  assert.equal(batch.ignored, 1);
  assert.equal(batch.entries.length, 2);
  assert.equal(batch.rejected.length, 0);
  const [a, b] = await Promise.all(batch.entries.map(entry => extract(zip, entry, batch.directoryStart)));
  assert.equal(a.file.name, 'one.jar');
  assert.equal(a.digest, b.digest);
  assert.deepEqual(Buffer.from(await a.file.arrayBuffer()), jar);
});

test('rejects traversal and oversized members but can process valid siblings', async () => {
  const zip = archive([{ path: '../../evil.jar', contents: jar },
    { path: 'large.jar', contents: Buffer.alloc(400) }, { path: 'one.jar', contents: jar }]);
  const batch = await inspect(zip, 399);
  assert.deepEqual(batch.rejected.map(entry => entry.name), ['../../evil.jar', 'large.jar']);
  assert.equal(batch.entries.length, 1);
  assert.equal((await extract(zip, batch.entries[0], batch.directoryStart)).file.name, 'one.jar');
});

test('rejects invalid CRC and deflate output larger than declared', async () => {
  const zip = archive([{ path: 'crc.jar', contents: jar, crc: 0 },
    { path: 'bad-size.jar', contents: jar, method: 8, declared: 7 }]);
  const batch = await inspect(zip);
  for (const entry of batch.entries) await assert.rejects(extract(zip, entry, batch.directoryStart), /damaged/);
});

test('rejects oversized, non-ZIP, empty-content and over-count archives before upload', async () => {
  await assert.rejects(inspect({ name: 'huge.zip', size: 513 * 1024 * 1024 }), /512 MB/);
  await assert.rejects(inspect(new File([jar], 'game.jar')), /Choose a .zip/);
  await assert.rejects(inspect(new File([jar], 'notes.zip')), /No JAR/);
  const tooMany = archive(Array.from({ length: 1001 }, (_, i) => ({ path: i + '.jar', contents: jar })));
  await assert.rejects(inspect(tooMany), /1,000 JARs/);
});
