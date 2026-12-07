// A Vercel function: remove one bundled game and its owned assets in a single
// GitHub commit. The token must have Contents: read/write on this repo only.
const REPO = 'Michealshodipo56/jarcade';
const BRANCH = 'main';
const ADMIN_API = 'https://jarcade-api.145-241-223-113.nip.io/api/admin/me';
const GH = `https://api.github.com/repos/${REPO}`;
const categories = new Set(['racing', 'sports', 'action', 'adventure', 'puzzle', 'shooting', 'arcade', 'rpg', 'strategy', 'horror', 'simulation', 'casual', 'general']);

function listingId(category, name) {
  return 'catalog-' + category.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function github(path, options = {}) {
  const response = await fetch(`${GH}${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.JARCADE_GITHUB_CONTENTS_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!response.ok) throw Object.assign(new Error(`GitHub request failed (${response.status}).`), { status: response.status === 409 || response.status === 422 ? 409 : 502 });
  return response.json();
}

async function jsonFile(path, entries) {
  const source = entries.find(item => item.type === 'blob' && item.path === path);
  if (!source) throw Object.assign(new Error('Catalog source is unavailable.'), { status: 409 });
  const file = await github(`/git/blobs/${source.sha}`);
  if (file.encoding !== 'base64') throw new Error('Catalog source is unavailable.');
  return JSON.parse(Buffer.from(file.content.replace(/\s/g, ''), 'base64').toString('utf8'));
}

function assetPath(value, prefix) {
  if (typeof value !== 'string' || value.includes('..') || value.includes('\\') || value.includes('?') || value.includes('#')) return '';
  return value.startsWith(prefix) && /^[a-zA-Z0-9_./-]+$/.test(value) ? value : '';
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ configured: Boolean(process.env.JARCADE_GITHUB_CONTENTS_TOKEN) });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  const origin = req.headers.origin;
  if (!origin || origin !== `https://${req.headers.host}`) return res.status(403).json({ error: 'Same-origin request required.' });
  const bearer = req.headers.authorization || '';
  if (!/^Bearer\s+\S+$/.test(bearer)) return res.status(401).json({ error: 'Sign in first.' });
  if (!process.env.JARCADE_GITHUB_CONTENTS_TOKEN) return res.status(503).json({ error: 'Bundled game deletion is not configured yet.' });
  const { id, kind } = req.body || {};
  if (typeof id !== 'string' || id.length > 200 || !/^[\w-]+$/.test(id) || !['registry', 'listing'].includes(kind)) return res.status(400).json({ error: 'Invalid game selection.' });

  try {
    const auth = await fetch(ADMIN_API, { headers: { Authorization: bearer, Accept: 'application/json' }, cache: 'no-store' });
    if (!auth.ok || (await auth.json()).role !== 'super_admin') return res.status(403).json({ error: 'Super Admin access required.' });

    const ref = await github(`/git/ref/heads/${BRANCH}`);
    const parent = ref.object?.sha;
    const commit = await github(`/git/commits/${parent}`);
    const tree = await github(`/git/trees/${commit.tree.sha}?recursive=1`);
    if (tree.truncated) throw Object.assign(new Error('Repository tree is too large to verify safely.'), { status: 409 });
    const paths = new Set(tree.tree.filter(item => item.type === 'blob').map(item => item.path));
    const changed = [];
    let gameName;

    if (kind === 'registry') {
      const path = 'games/published.json';
      const data = await jsonFile(path, tree.tree);
      const matches = data.games.filter(game => game.id === id);
      if (matches.length !== 1) return res.status(404).json({ error: 'Published game not found or ambiguous.' });
      const game = matches[0];
      gameName = game.name;
      data.games = data.games.filter(item => item !== game);
      changed.push({ path, content: JSON.stringify(data, null, 2) + '\n' });
      if (typeof game.jar !== 'string' || !/^[a-zA-Z0-9_.-]+\.jar$/i.test(game.jar)) throw Object.assign(new Error('Unexpected game file path.'), { status: 409 });
      const sharedJar = data.games.some(item => item.jar === game.jar);
      if (!sharedJar) {
        const jars = [...paths].filter(item => item.startsWith('java/') && item.endsWith('/' + game.jar));
        if (!jars.length) throw Object.assign(new Error('Game JAR was not found in the repository.'), { status: 409 });
        for (const jar of jars) changed.push({ path: jar, sha: null });
      }
      const cover = assetPath(game.thumb || game.thumbnail || game.cover, 'thumbnails/');
      if (cover && paths.has(cover) && !data.games.some(item => [item.thumb, item.thumbnail, item.cover].includes(cover))) changed.push({ path: cover, sha: null });
    } else {
      const category = id.match(/^catalog-([a-z]+)-/)?.[1];
      if (!categories.has(category)) return res.status(400).json({ error: 'Invalid category.' });
      const path = `games/categories/${category}.json`;
      const data = await jsonFile(path, tree.tree);
      if (!Array.isArray(data)) throw Object.assign(new Error('Unexpected category format.'), { status: 409 });
      const matches = data.filter(game => listingId(category, game.n || '') === id);
      if (matches.length !== 1) return res.status(404).json({ error: 'Catalog game not found or ambiguous.' });
      gameName = matches[0].n;
      changed.push({ path, content: JSON.stringify(data.filter(item => item !== matches[0])) + '\n' });
    }

    for (const item of changed) {
      if (!paths.has(item.path)) throw Object.assign(new Error('Catalog source changed; refresh and retry.'), { status: 409 });
      if (item.content !== undefined) {
        const blob = await github('/git/blobs', { method: 'POST', body: JSON.stringify({ content: item.content, encoding: 'utf-8' }) });
        item.sha = blob.sha;
      }
      delete item.content;
      item.mode = '100644';
      item.type = 'blob';
    }
    const next = await github('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree: changed }) });
    const message = `Remove bundled game: ${String(gameName).slice(0, 90)}`;
    const revision = await github('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: next.sha, parents: [parent] }) });
    await github(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: revision.sha, force: false }) });
    return res.status(200).json({ ok: true, commit: revision.sha, deploymentPending: true });
  } catch (error) {
    console.error('bundled game deletion:', error);
    return res.status(error.status || 502).json({ error: error.status === 409 ? error.message : 'Could not remove the game. No deletion was confirmed.' });
  }
}
