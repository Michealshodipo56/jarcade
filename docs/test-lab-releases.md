# Test Lab and player releases

Jarcade builds its player from one repository. Vercel serves the approved deployment at the public domain. A staged Production deployment has its own URL, browser storage and game assets. In Test Lab, enter that unique deployment URL and use **Play candidate** to open a bundled game with the staged player in a new tab. The regular Play button and the moderation queue keep using the current site. The candidate tab does not carry the admin session or change catalog status.

## Fix once, test the matching games

Start with a representative failure and record its cause in [learning.md](../learning.md). Fix shared runtime defects in the emulator once. For display compatibility, add a narrowly scoped rule to `GAME_OVERRIDES` in `src/scripts/games/display-profiles.js`. Match proven builds or a verified family of builds. A shared resolution alone does not establish that all games need the same rotation. The candidate and live player both use this same profile resolver from their respective release.

Use a single inventory for both runs. By default the runner reads the deployment's bundled catalog. For large batches, pass `--inventory inventory.json`. The file has a `games` array. Each game needs a stable `id` and one or more JAR references. These are the supported fields.

| Field | Purpose |
|---|---|
| `name`, `id` | Display title and stable build identifier |
| `jar` | Bundled filename, same-origin absolute path, or an HTTPS game URL |
| `desktopJar`, `mobileJar` | Optional per-device JAR references or object paths |
| `devices` | Player names to test, `desktop` and/or `mobile` |
| `canvasSize`, `desktopCanvasSize`, `mobileCanvasSize` | Optional launch size hints |
| `className` | Optional MIDlet entry point from the catalog |

The existing `games/test_manifest.json` can be used as an inventory. For its `games/…` object keys, supply `--storage https://your-storage-origin/`. Use known storage URLs for inventory entries where the JAR isn't part of the deployment. A listing without a usable JAR can't be played. Pin external JARs to versioned objects if their results will inform promotion. Bundled files are already part of the staged deployment.

```sh
npm ci
npx playwright install chromium

npm run test:lab -- --url "$LIVE_DEPLOYMENT" --inventory inventory.json --out .test-lab/live
npm run test:lab -- --url "$CANDIDATE_DEPLOYMENT" --inventory inventory.json --out .test-lab/candidate
npm run test:lab:compare -- .test-lab/live .test-lab/candidate
```

Use `--match 'game_id|size-480x800'` to target a cohort. Use `--workers 3` per machine and `--shard 1/8` through `--shard 8/8` to distribute work, then collect reports into the corresponding run directory. Use a new output directory for a different run. `--resume` reuses successful results with existing screenshots for the same unique deployment, bundled game and test settings. External JARs are rechecked on every run. Set `VERCEL_AUTOMATION_BYPASS_SECRET` in the runner's environment if the deployment is protected. The runner sends it only to the supplied Jarcade deployment origin.

Each batch job starts a disposable Chromium process. The runner kills it after the job or its deadline and continues with the next game. Reports flag renderer crashes and jobs that exceed the deadline alongside canvas size, rotation, errors and screenshots when available. Run large or suspect batches on a dedicated worker with operating-system memory and CPU limits. Browser processes on one machine still share its resources. Review stalled or unavailable jobs and look at screenshots for orientation and clipping. A frame can be a splash screen or a menu. Confirm gameplay and controls manually for representative fixes, and use real phones for mobile input checks. The report leaves catalog status to the admin.

## Promote what was tested

Vercel Production domain auto-assignment must be disabled for Jarcade. Commits to the production branch then create staged builds without replacing the current public deployment. For CLI staging, use `vercel deploy --prod --skip-domain` from the linked project. Record the current live deployment URL and the unique staged deployment URL.

1. Run the affected games against the candidate and review the results.
2. Compare a working regression cohort on the live and candidate deployments. Include representative portrait, landscape, touch and keyboard games. Compare reports from the same inventory. Investigate any newly missing output or changed display settings before release. An intentional display change belongs in the affected cohort.
3. Promote the tested **staged Production deployment** by its exact URL in Vercel. A preview promotion rebuilds the app, so it cannot serve as evidence for the exact production artifact.
4. Verify the public domain points to the tested deployment, then publish any games awaiting moderation. Shared player promotion and game publication are separate actions. If a player release causes a problem, roll back to the previous deployment in Vercel.

See [Vercel's staged production workflow](https://vercel.com/docs/deployments/promoting-a-deployment).
