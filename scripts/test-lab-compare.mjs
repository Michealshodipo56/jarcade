import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

async function readRun(directory) {
  const filenames = (await readdir(directory)).filter(name => /^report-\d+-of-\d+\.json$/.test(name));
  if (!filenames.length) throw new Error('No batch reports in ' + directory);
  const reports = await Promise.all(filenames.map(async name => JSON.parse(await readFile(join(directory, name)))));
  const { origin, inventory, shards } = reports[0];
  if (reports.length !== shards || new Set(reports.map(report => report.shard)).size !== shards ||
      reports.some(report => report.origin !== origin || report.inventory !== inventory || report.shards !== shards ||
        report.shard < 1 || report.shard > shards || !report.results.length)) {
    throw new Error('Reports must contain every shard of one deployment and inventory: ' + directory);
  }
  const results = new Map();
  for (const report of reports) {
    for (const result of report.results) {
      if (results.has(result.key)) throw new Error('Duplicate result: ' + result.key);
      results.set(result.key, result);
    }
  }
  return { origin, inventory, results };
}

const [, , liveDirectory, candidateDirectory] = process.argv;
if (!liveDirectory || !candidateDirectory) throw new Error('Usage: npm run test:lab:compare -- LIVE_RESULTS CANDIDATE_RESULTS');
const live = await readRun(liveDirectory);
const candidate = await readRun(candidateDirectory);
if (live.origin === candidate.origin || live.inventory !== candidate.inventory ||
    live.results.size !== candidate.results.size || [...live.results.keys()].some(key => !candidate.results.has(key))) {
  throw new Error('Compare different deployments using the same complete inventory.');
}

let regressions = 0;
let working = 0;
for (const [key, before] of live.results) {
  const after = candidate.results.get(key);
  if (before.status !== 'rendering') continue;
  working++;
  // A rendering signal alone cannot detect rotated or incorrectly sized content.
  const sameDisplay = ['width', 'height', 'rotate'].every(field => before.evidence?.[field] === after.evidence?.[field]);
  if (after.status !== 'rendering' || !sameDisplay) {
    regressions++;
    console.log('Needs review:', before.name || key, before.platform, before.status, '→', after.status,
      sameDisplay ? '' : '(display settings changed)');
  }
}
console.log(JSON.stringify({ live: live.origin, candidate: candidate.origin, working, regressions }, null, 2));
if (!working || regressions) process.exitCode = 2;
