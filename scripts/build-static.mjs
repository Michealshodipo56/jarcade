import { appendFile, cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { buildGameArtManifest } from './game-art-manifest.mjs';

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

// Card art and modal icons can be released independently.
const gameArtFiles = await readdir('images/game-art').catch((err) => {
  if (err.code === 'ENOENT') return [];
  throw err;
});
const { games: publishedGames, quarantinedJars = [] } = JSON.parse(await readFile('games/published.json', 'utf8'));
const gameArtManifest = buildGameArtManifest(gameArtFiles, publishedGames);

await rm(output, { recursive: true, force: true });
await mkdir(output);
await writeFile(join(output, 'game-quarantine.js'),
  'window.JARCADE_QUARANTINED_JARS = ' + JSON.stringify(quarantinedJars) + ';\n');
await writeFile(join(output, 'game-art-data.js'),
  'window.JARCADE_GAME_ART = ' + JSON.stringify(gameArtManifest) + ';\n');

const templates = new Map(await Promise.all(
  ['arcade-start', 'arcade-nav', 'arcade-footer', 'arcade-drawer', 'game-dialogs', 'arcade-game-card']
    .map(async (name) => [name, await readFile(join('src/templates', name + '.html'), 'utf8')])
));

function renderPage(html, file) {
  if (!html.includes('<!-- arcade-start -->')) return html;
  const [start, drawer] = ['arcade-start', 'arcade-drawer'].map((name) => {
    const nav = templates.get('arcade-nav')
      .replace(`href="${file}"`, `href="${file}" aria-current="page"`)
      .replace('{{signout}}', name === 'arcade-drawer' ? 'id="arc-drawer-signout"' : 'onclick="toggleLogin()"');
    return templates.get(name).replace('{{nav}}', nav.trimEnd());
  });
  return html
    .replace('<!-- arcade-start -->', () => start.trim())
    .replace('<!-- arcade-drawer -->', () => drawer.trim())
    .replace('<!-- arcade-footer -->', () => templates.get('arcade-footer').trim())
    .replace('<!-- game-dialogs -->', () => templates.get('game-dialogs').trim())
    .replace('</head>', '<link rel="stylesheet" href="/game-input-guide.css?v=2">\n<script src="/game-input-guide.js?v=2" defer></script>\n</head>')
    .replace('<!-- arcade-game-card -->', () => templates.get('arcade-game-card').trim())
    .replace(/(<script\s+src="(?:\.\/)?uploads\.js[^"]*"[^>]*><\/script>)/, '<script src="/upload-playback.js?v=public-upload-size-1" defer></script>\n$1')
    // The popup markup and its renderer must update together on cached clients.
    .replace(/\b(href|src)="(?:\.\/)?(index\.css|main\.js|profile\.js|storage\.js|uploads\.js|game-launcher\.js|social\.js|auth\.js|config\.js|dashboard\.js|arcade-cards\.js|game-art\.js|display-profiles\.js)(?:\?[^"]*)?"/g,
      (_, attribute, asset) => attribute + '="' + asset + '?v=' + (asset === 'uploads.js' ? 'creed-editions-1' : asset === 'storage.js' ? 'archive-playback-2' : ['display-profiles.js', 'game-launcher.js'].includes(asset) ? 'archive-autofit-2' : ['index.css', 'social.js'].includes(asset) ? 'active-reports' : ['game-art.js', 'main.js'].includes(asset) ? 'creed-editions-1' : asset === 'profile.js' ? 'community-art-1' : 'fast-arcade') + '"');
}

const staged = new Set();
for (const directory of rootAssetSources) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !assetTypes.has(extname(entry.name))) continue;
    if (staged.has(entry.name)) throw new Error(`Duplicate public asset: ${entry.name}`);
    staged.add(entry.name);
    const source = join(directory, entry.name);
    const target = join(output, entry.name);
    if (directory === 'src/pages' && extname(source) === '.html') {
      await writeFile(target, renderPage(await readFile(source, 'utf8'), entry.name));
    } else {
      await cp(source, target);
    }
  }
}

for (const directory of assetDirectories) {
  await cp(directory, join(output, directory), {
    recursive: true,
    filter: async (path) => {
      if (quarantinedJars.some(jar => path === join('java', 'jar', jar))) return false;
      if (path === join('java', 'certs') || path.startsWith(join('java', 'certs') + '/')) return false;
      return (await stat(path)).isDirectory() || assetTypes.has(extname(path));
    },
  });
}

// The Oracle API allows the production browser origin. Preview builds read
// arcade API requests through the Vercel rewrites without changing that allowlist.
if (process.env.VERCEL_ENV === 'preview') {
  await appendFile(join(output, 'config.js'), "\nwindow.JARCADE_API_URL = '/api/preview';\n");
}

console.log('Staged static site in public/');
