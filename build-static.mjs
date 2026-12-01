import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

const output = 'public';
const assetTypes = new Set([
  '.html', '.css', '.js', '.json', '.webmanifest', '.svg', '.ico',
  '.webp', '.png', '.jpg', '.jpeg', '.gif', '.woff', '.woff2', '.ttf',
  '.wasm', '.jar', '.jad', '.webapp',
]);
const assetDirectories = new Set(['admin', 'games', 'images', 'java', 'thumbnails']);
const excludedFiles = new Set([
  'neon-auth-entry.js', 'build-static.mjs', 'package.json', 'package-lock.json',
]);

await rm(output, { recursive: true, force: true });
await mkdir(output);

for (const entry of await readdir('.', { withFileTypes: true })) {
  if (entry.isFile() && assetTypes.has(extname(entry.name)) && !excludedFiles.has(entry.name)) {
    await cp(entry.name, join(output, entry.name));
  } else if (entry.isDirectory() && assetDirectories.has(entry.name)) {
    await cp(entry.name, join(output, entry.name), {
      recursive: true,
      filter: async (path) => {
        if (path === join('java', 'certs') || path.startsWith(join('java', 'certs') + '/')) return false;
        return (await stat(path)).isDirectory() || assetTypes.has(extname(path));
      },
    });
  }
}

console.log('Staged static site in public/');
