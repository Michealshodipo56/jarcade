import { chromium } from 'playwright';
import { mkdir, readFile, writeFile, rename, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({ options: {
  url: { type: 'string' }, inventory: { type: 'string' }, match: { type: 'string' },
  out: { type: 'string', default: '.test-lab' }, workers: { type: 'string', default: '3' },
  seconds: { type: 'string', default: '60' }, shard: { type: 'string', default: '1/1' },
  resume: { type: 'boolean' }, adaptive: { type: 'boolean' }, storage: { type: 'string' },
} });
const origin = new URL(args.url);
const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const vercelDeployment = /^jarcade-[a-z0-9]+-michealshodipo56s-projects\.vercel\.app$/.test(origin.hostname);
if (bypassSecret && (!vercelDeployment || origin.protocol !== 'https:')) {
  throw new Error('The deployment bypass secret can only be used with a unique Jarcade deployment URL.');
}
const catalogHeaders = bypassSecret ? { 'x-vercel-protection-bypass': bypassSecret } : {};
const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
if (origin.href !== origin.origin + '/' || origin.username || origin.password ||
    (origin.protocol !== 'https:' && !(local && origin.protocol === 'http:'))) {
  throw new Error('Use a deployment origin or a local HTTP server.');
}
if (args.resume && (local || !vercelDeployment)) {
  throw new Error('Resume requires a unique Jarcade deployment URL.');
}
const [shard, shards] = args.shard.split('/').map(Number);
const workers = Number(args.workers);
const seconds = Number(args.seconds);
if (!/^\d+\/\d+$/.test(args.shard) || !Number.isSafeInteger(shards) || shard < 1 || shard > shards ||
    !Number.isInteger(workers) || workers < 1 || workers > 16 ||
    !Number.isInteger(seconds) || seconds < 1 || seconds > 300) {
  throw new Error('Use --workers 1–16, --seconds 1–300, and --shard N/TOTAL.');
}
const storage = args.storage ? new URL(args.storage) : null;
if (storage && (storage.protocol !== 'https:' || storage.username || storage.password ||
    storage.search || storage.hash || !storage.pathname.endsWith('/'))) {
  throw new Error('Use an HTTPS storage base URL ending in /.');
}
const digest = value => createHash('sha256').update(value).digest('hex');
const inventory = args.inventory ? JSON.parse(await readFile(args.inventory, 'utf8'))
  : await fetch(new URL('/games/published.json', origin), { headers: catalogHeaders, redirect: 'error' }).then(response => {
    if (!response.ok) throw new Error('Catalog download failed: HTTP ' + response.status);
    return response.json();
  });
const filter = new RegExp(args.match ?? '.', 'i');
const jobs = [];
const seen = new Set();
for (const game of inventory.games) {
  if (!filter.test([game.id, game.name, game.canvasSize, game.jar, game.desktopJar, game.mobileJar].join(' '))) continue;
  for (const platform of args.adaptive ? ['desktop', 'mobile'] : (game.devices ?? ['desktop', 'mobile'])) {
    if (!['desktop', 'mobile'].includes(platform)) throw new Error('Unsupported player: ' + platform);
    const jar = game[platform + 'Jar'] ?? game.jar;
    if (!jar) continue;
    const key = JSON.stringify([game.id, platform]);
    const jarReference = storage && jar.startsWith('games/') ? new URL(jar, storage).href : jar;
    const input = { key, name: game.name, platform, jar: jarReference, size: game[platform + 'CanvasSize'] ?? game.canvasSize, midlet: game.className,
      ...(args.adaptive ? { adaptive: true, touch: game.touch } : {}) };
    if (!game.id || seen.has(key)) throw new Error('Missing or duplicate inventory ID: ' + key);
    seen.add(key);
    jobs.push(input);
  }
}
jobs.sort((a, b) => a.key.localeCompare(b.key));
const queue = jobs.filter((_, i) => i % shards === shard - 1);
if (!queue.length) throw new Error('No playable inputs in this shard.');

function launchUrl(job) {
  const url = new URL(job.platform === 'mobile' ? '/java/mobile.html' : '/java/main.html', origin);
  const jar = new URL(job.jar.startsWith('games/') ? '/' + job.jar : job.jar, new URL('/java/jar/', origin));
  if (!['https:', 'http:'].includes(jar.protocol) || jar.username || jar.password || !jar.pathname.endsWith('.jar')) {
    throw new Error('Invalid JAR URL');
  }
  if (jar.origin !== origin.origin && jar.protocol !== 'https:') throw new Error('External game files require HTTPS');
  // The emulator splits its JAR list on colons, so use a same-origin path.
  url.searchParams.set('jars', jar.origin === origin.origin
    ? jar.pathname.replaceAll(':', '%3A') + jar.search.replaceAll(':', '%3A')
    : '/__test_lab_game.jar');
  url.searchParams.set('sourceJar', decodeURIComponent(jar.pathname.split('/').pop()));
  if (job.size) url.searchParams.set('canvasSize', job.size);
  if (job.midlet) url.searchParams.set('midletClassName', job.midlet);
  url.searchParams.set('gamepad', '1');
  if (job.adaptive) {
    url.searchParams.set('adaptive', '1');
    if (typeof job.touch === 'boolean') url.searchParams.set('touch', job.touch ? '1' : '0');
  }
  return { url, jar };
}

await mkdir(args.out, { recursive: true });
const results = [];
let next = 0;
async function runJob(job) {
  const { url, jar } = launchUrl(job);
  const signature = digest(JSON.stringify([origin.origin, job, seconds, 2]));
  const record = join(args.out, signature + '.json');
  const screenshot = signature + '.png';
  const bundled = jar.origin === origin.origin && jar.pathname.startsWith('/java/jar/');
  if (args.resume && bundled) {
    try {
      const saved = JSON.parse(await readFile(record, 'utf8'));
      if (saved.signature === signature && saved.status === 'rendering') {
        await stat(join(args.out, screenshot));
        return saved;
      }
    } catch { /* Missing evidence means run the job again. */ }
  }
  const server = await chromium.launchServer({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    host: '127.0.0.1',
    timeout: 15000,
  });
  let timer;
  let result;
  try {
    const deadline = new Promise(resolve => {
      timer = setTimeout(() => resolve({
        ...job, signature, status: 'timeout',
        errors: ['The isolated browser exceeded the job deadline.'],
      }), (seconds + 5) * 1000);
    });
    result = await Promise.race([
      deadline,
      chromium.connect(server.wsEndpoint()).then(browser => inspectGame(browser, job, url, jar, signature, screenshot)),
    ]);
  } finally {
    clearTimeout(timer);
    // Force termination outside the game renderer, including when its event loop is blocked.
    await server.kill();
  }
  await writeFile(record + '.tmp', JSON.stringify(result));
  await rename(record + '.tmp', record);
  return result;
}

async function inspectGame(browser, job, url, jar, signature, screenshot) {
  const context = await browser.newContext(job.platform === 'mobile'
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }
    : { viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  if (bypassSecret) {
    await context.route(request => request.origin === origin.origin, async route => {
      try {
        const response = await route.fetch({
          headers: { ...route.request().headers(), ...catalogHeaders }, maxRedirects: 0, timeout: seconds * 1000,
        });
        await route.fulfill({ response });
      } catch { await route.abort(); }
    });
  }
  const page = await context.newPage();
  const requestUrl = new URL(url.searchParams.get('jars'), origin).href;
  if (jar.origin !== origin.origin) {
    await page.route(requestUrl, async route => {
      try {
        const response = await route.fetch({ url: jar.href, timeout: seconds * 1000, maxRedirects: 4 });
        await route.fulfill({ response });
      } catch {
        await route.fulfill({ status: 502, body: 'Game file unavailable' });
      }
    });
  }
  const errors = [];
  page.on('pageerror', error => { if (errors.length < 10) errors.push(error.message); });
  page.on('console', event => { if (event.type() === 'error' && errors.length < 10) errors.push(event.text().slice(0, 500)); });
  let crashed = false;
  page.on('crash', () => { crashed = true; });
  let jarStatus;
  page.on('response', response => {
    if (response.url() === requestUrl) jarStatus = response.status();
  });
  const started = Date.now();
  let evidence;
  let status = 'review';
  try {
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: seconds * 1000 });
    if (!response?.ok() || new URL(page.url()).origin !== origin.origin) {
      throw new Error('Player page could not be opened (HTTP ' + (response?.status() ?? 'unknown') + ')');
    }
    if (new URL(page.url()).pathname === '/game-unavailable.html') {
      status = 'unavailable';
      throw new Error('This build is on hold.');
    }
    const frame = await page.waitForFunction(() => {
      const source = document.querySelector('#canvas');
      if (!source || !source.width || !source.height) return false;
      const small = document.createElement('canvas');
      small.width = small.height = 16;
      const ctx = small.getContext('2d');
      ctx.drawImage(source, 0, 0, 16, 16);
      const pixels = ctx.getImageData(0, 0, 16, 16).data;
      let min = 255, max = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) continue;
        min = Math.min(min, pixels[i], pixels[i + 1], pixels[i + 2]);
        max = Math.max(max, pixels[i], pixels[i + 1], pixels[i + 2]);
      }
      if (max - min < 24) return false;
      const sample = small.toDataURL();
      if (!window.__jarcadeBatchFirstFrame) {
        window.__jarcadeBatchFirstFrame = sample;
        return false;
      }
      if (window.__jarcadeBatchFirstFrame === sample) return false;
      const rect = source.getBoundingClientRect();
      return { width: source.width, height: source.height, visibleWidth: rect.width,
        visibleHeight: rect.height, rotate: new URL(location.href).searchParams.get('rotate') };
    }, undefined, { timeout: Math.max(1, seconds * 1000 - (Date.now() - started)), polling: 500 }).catch(async error => {
      if (!job.adaptive || error.name !== 'TimeoutError') throw error;
      const still = await page.evaluate(() => {
        const canvas = document.getElementById('canvas');
        if (!window.__jarcadeBatchFirstFrame || !canvas) return null;
        const rect = canvas.getBoundingClientRect();
        return { width: canvas.width, height: canvas.height, visibleWidth: rect.width, visibleHeight: rect.height };
      });
      if (!still) throw error;
      evidence = still;
      return null;
    });
    if (frame) evidence = await frame.jsonValue();
    if (job.adaptive) {
      const layout = await page.evaluate(() => {
        const screen = document.getElementById('canvas').getBoundingClientRect();
        const keypad = document.querySelector('.adaptive-keypad');
        const box = keypad?.hidden ? null : keypad?.getBoundingClientRect();
        return {
          inputMode: document.body.dataset.inputMode,
          rotation: window.JarcadeAdaptivePlayer?.rotation(),
          visibleKeys: box ? keypad.querySelectorAll('button').length : 0,
          fits: screen.left >= -1 && screen.top >= 0 && screen.right <= innerWidth + 1 && screen.bottom <= innerHeight + 1,
          controlsClear: !box || screen.right <= box.left || screen.bottom <= box.top,
        };
      });
      evidence = { ...evidence, ...layout };
      if (!layout.fits || !layout.controlsClear || !layout.inputMode) {
        throw new Error('Adaptive game screen or controls did not fit.');
      }
    }
    if (evidence.visibleWidth > 0 && evidence.visibleHeight > 0) status = frame ? 'rendering' : 'static-screen';
  } catch (error) {
    if (error.name === 'TimeoutError') status = 'timeout';
    errors.push(error.message.slice(0, 500));
  }
  if (jarStatus >= 400) status = 'unavailable';
  let image;
  try {
    await page.screenshot({ path: join(args.out, screenshot), timeout: 4000 });
    image = screenshot;
  } catch { status = status === 'rendering' ? 'review' : status; }
  if (crashed) status = 'crash';
  return { ...job, signature, status, evidence, screenshot: image, jarStatus, errors, elapsedMs: Date.now() - started };
}

await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async () => {
  while (next < queue.length) {
    const job = queue[next++];
    let result;
    try { result = await runJob(job); }
    catch (error) { result = { ...job, status: 'review', errors: [error.message] }; }
    results.push(result);
    console.log(result.status, job.platform, job.name ?? job.key);
  }
}));
results.sort((a, b) => a.key.localeCompare(b.key));
const report = { origin: origin.origin, shard, shards, inventory: digest(JSON.stringify(jobs)), results };
const output = join(args.out, `report-${shard}-of-${shards}.json`);
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(output);
if (results.some(result => result.status !== 'rendering')) process.exitCode = 2;
