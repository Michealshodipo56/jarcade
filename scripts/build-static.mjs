import { appendFile, cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

const output = 'public';
const assetTypes = new Set([
  '.html', '.css', '.js', '.json', '.webmanifest', '.svg', '.ico',
  '.webp', '.png', '.jpg', '.jpeg', '.gif', '.woff', '.woff2', '.ttf',
  '.wasm', '.jar', '.jad', '.webapp',
]);
const assetDirectories = ['admin', 'games', 'images', 'java', 'thumbnails'];
// Source organization is independent of the established public URL layout.
const rootAssetSources = [
  'src/pages', 'src/styles', 'src/scripts/pages', 'src/scripts/core',
  'src/scripts/games', 'src/scripts/ui', 'src/scripts/generated',
  'src/config', 'src/pwa', 'tests/browser',
];

await rm(output, { recursive: true, force: true });
await mkdir(output);

const staged = new Set();
for (const directory of rootAssetSources) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !assetTypes.has(extname(entry.name))) continue;
    if (staged.has(entry.name)) throw new Error(`Duplicate public asset: ${entry.name}`);
    staged.add(entry.name);
    await cp(join(directory, entry.name), join(output, entry.name));
  }
}

for (const directory of assetDirectories) {
  await cp(directory, join(output, directory), {
    recursive: true,
    filter: async (path) => {
      if (path === join('java', 'certs') || path.startsWith(join('java', 'certs') + '/')) return false;
      return (await stat(path)).isDirectory() || assetTypes.has(extname(path));
    },
  });
}

// The Oracle API allows the production browser origin. Preview builds read
// the public feed through the Vercel rewrites without changing that allowlist.
if (process.env.VERCEL_ENV === 'preview') {
  await appendFile(join(output, 'config.js'), "\nwindow.JARCADE_API_URL = '/api/preview';\n");
}

console.log('Staged static site in public/');
