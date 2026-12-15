# Jarcade game compatibility learning log

This file records diagnosed game problems, the fix applied, and the evidence used to verify it. Match the exact JAR build before reusing a fix: games sharing a title or screen dimensions may render differently.

## Workflow for future fixes

1. Read this log and `src/scripts/games/display-profiles.js` before editing a game profile.
2. Reproduce the reported issue from Admin → Test lab. Record the JAR filename, player, launch URL and visible symptom.
3. Let startup finish. Inspect sound prompts, menus and an actual level: splash images alone are insufficient.
4. Check the live canvas dimensions, declared launch size and display transform. A 480×800 canvas does not prove that the pixels need rotation.
5. Add a narrow build-specific rule to `GAME_OVERRIDES`. Specify both `desktopRotate` and `mobileRotate`; explicit `null` removes inherited rotation. Do not change the shared dimension profile to fix one game.
6. Preserve `sourceJar` for blob/cache launches so the same override still matches. `ensureLaunchProfile()` also corrects old direct emulator URLs before runtime configuration loads.
7. Run `node --test tests/unit/*.test.mjs` and `npm run build`. Stage the build, then use the [Test Lab release workflow](docs/test-lab-releases.md) to batch-test affected games and compare working games before production promotion. Visually verify the player and controls. Check whether cached profiles are masking a change.
8. Record the actual verification scope here. After a successful retest, save Passed in Test Lab; this moves the game to Ready to publish while keeping it hidden. Publishing is a separate final action.

## 2026-12-14 — Sideways games caused by inherited display rotation

### Art of War 2: Global Confederation

- Exact build: `art_of_war_2_global_260793.jar`
- MIDlet: `aow2`
- Report: Sideways or upside down.
- Reproduction: desktop Test Lab launch selected `size-480x800` and inherited `rotate=270`. The title, sound prompt and text were sideways.
- Diagnosis: this build draws upright in the emulator canvas; rotating its container by 270 degrees introduces the error.
- Applied fix: match `/art[_-]?of[_-]?war[_-]?2[_-]?global.*260793/i`; retain `sizeKey: '480x800'` and `canvasSize: 'size-480x800'`; set `desktopRotate: null` and `mobileRotate: null`.
- Verification: on deployed commit `6517df4`, the URL's stale `rotate=270` parameter was removed automatically. Confirmed upright title, sound selection, difficulty selection, introduction, Mission 1 Pucallpa map and in-mission terrain/dialogue. Enter advanced the menus and mission setup.
- Scope: desktop visual verification. Mobile profile resolution is covered by automated tests; physical phone gameplay was not tested. Existing narrow internal artwork/viewport behavior was not changed by this orientation fix.
- Moderation: saved Passed with notes; confirmed in Ready to publish. Not returned to the public catalog.

### Monsters vs. Aliens

- Exact build: `monsters_vs_aliens_239371.jar`
- MIDlet: `GluMIDlet_MVA`
- Report: Sideways or upside down.
- Reproduction: desktop Test Lab launch inherited `rotate=270` from `size-480x800`; the sound selector and artwork were sideways.
- Diagnosis: the build already renders upright and needs no container rotation.
- Applied fix: match `/monsters[_-]?vs[_-]?aliens.*239371/i`; retain `sizeKey: '480x800'` and `canvasSize: 'size-480x800'`; set `desktopRotate: null` and `mobileRotate: null`.
- Verification: on deployed commit `6517df4`, confirmed upright sound selection, level list, loading text, and the first level (Fight or Flight?) with the character, terrain and dialogue upright. Enter selected the level and started play.
- Scope: desktop visual verification. Mobile profile resolution is covered by automated tests; physical phone gameplay was not tested. Catalog device support was not expanded.
- Moderation: saved Passed with notes; confirmed in Ready to publish. Not returned to the public catalog.

### Regression coverage and cache delivery

- `tests/unit/display-profiles.test.mjs` checks both exact builds on desktop and mobile, including blob launches identified by `sourceJar`, and removal of an old `rotate=270` parameter.
- Different build IDs and N.O.V.A. 3 retain the existing 270-degree landscape profile. Do not copy these overrides to all 480×800 games.
- All 11 unit tests and the static build passed before the fix was released.
- Production's service worker could initially return a cached `display-profiles.js`, while the fresh deployment had the correction. `src/pwa/sw.js` now fetches same-origin launch profiles network-first, with the cached version available offline. An uncached offline profile returns 503 rather than HTML.
- No JAR modification or R2 replacement was needed. The fix is in the shared launch/display layer and the cache delivery policy.


## 2026-12-14 — Shrek Forever After startup stall

- Build: `shrek_forever_after_258802.jar`, MIDlet `GloftSHFA` (1.0.4).
- Report: the Gameloft loading logo remains on screen and appears frozen.
- Observed behavior: the standard desktop launch eventually reached sound selection, the main menu, and Instant Play gameplay. Startup work and timed splash screens can be slow; a splash alone does not establish a deadlock.
- Confirmed runtime defect: `CompiledMethodCache.clear()` and `restore()` constructed a Promise immediately and passed that Promise to `.then()`, instead of passing a callback. A fresh launch could access `database.transaction` before IndexedDB opened. The uncaught `window.onload` exception prevented the startup chain from running. This was reproduced in a fresh browser tab.
- Fix: defer both transactions until `openDatabase` resolves; make each returned Promise wait for its IndexedDB request. Await the launch-time cache clear alongside the other game resources before starting the VM, and allow a cache failure to fall back to startup. Keep per-launch clearing because obfuscated class names overlap across games.
- Files: `java/libs/compiled-method-cache.js`, `java/bld/main-all.js`, and versioned script references in both `java/main.html` and `java/mobile.html`.
- Regression checks: delayed database opening, operation completion, database rejection, startup ordering, and startup continuing after a cache failure are covered in `tests/unit/compiled-method-cache.test.mjs`. All 19 unit tests and the static build passed.
- Do not enable `forceRuntimeCompilation=1` as a Shrek fix: a diagnostic attempt triggered a JVM NullPointerException before the game started. Normal compilation settings remain in use.
- Cloud storage returned 404 for this desktop build during reproduction; the bundled JAR fallback loaded successfully. No game package or save data was replaced.

- Post-deployment verification: on `a62e14b`, a fresh deployment origin opened its cache successfully and advanced through logos, sound selection, the main menu, Instant Play loading, and the first level. Clicked Skip, moved Shrek right with the on-screen pad, and collected an item. Initial loading remained noticeable; this repair removes the cache startup failure rather than claiming instant loading. Verification used the desktop browser, not a physical phone.

## Browser-wide freeze report — Art of War 2: Global Confederation

The reported build was `art_of_war_2_global_260793.jar`. A previous release mistakenly held Call of Duty 4: Modern Warfare. That release's hold was removed from Call of Duty 4 and applied to Art of War 2. The cause is unconfirmed, and similar freezes have been reported across the catalog. The build and player apply the hold before startup. Automated batch tests launch each game in a disposable Chromium process and terminate that process at the deadline, so a hung renderer does not stop the queue. This is test containment. Public playback still needs a fault boundary with resource limits to address browser-wide freezes.

When a build passes Test Lab, record Desktop only for key controls or Mobile + desktop after verifying touch. The selected support is carried into the public catalog when published. The device selector activates when the API advertises support.

## 2026-12-15 — Blank screen launching cached registry games

- The Test Lab reproduced this on Asphalt 6: Adrenaline. The player split a downloaded JAR's `blob:https://…` value on colons, issued requests for URL fragments, then failed while reading `META-INF/MANIFEST.MF`. Keeping the URL intact still failed when the launcher page was unloaded and its blob URL disappeared.
- Keep the downloaded JAR in the existing IndexedDB game cache and wait for the write transaction to commit. Pass its cache key to the player so it can open the same bytes after navigation. Use the bundled package if the registry launch allows it and the cache is unavailable. Leave legacy relative JAR lists and uploaded JARs supported.
- To retest this symptom, start from the launcher and inspect the request after navigation. A direct link to a bundled JAR skips the failing handoff. Test both a downloaded JAR and the bundled fallback. Changing a display profile cannot fix a missing JAR.

## 2026-12-15 — Adaptive Test Lab controls and orientation

- Test Lab Play now chooses the player for the current device unless an admin selects a test layout. A keyboard-driven game opens with direction, select, soft and numeric keys on-screen. Touch-capable builds use the canvas directly with taps on phones or mouse input on desktop. Catalog touch metadata overrides JAR manifest hints. Unclassified builds start with virtual keys, with a toggle in the player.
- Fit the native LCD inside the available area after reserving room for controls. Read exact compatibility overrides, supplied sizes and JAR display metadata before using the default LCD size. Keep the framebuffer resolution independent of browser size. For rotated games invert the scaling and rotation before forwarding pointer coordinates.
- Width and height do not determine orientation. Reuse verified corrections for matching builds and keep unfamiliar builds upright by default. Use Rotate for an exception. A local adjustment is saved for that build or upload on the current browser. Check exceptions in the isolated Test Lab before recording shared corrections.
- Run `npm run test:lab -- --adaptive --url <test-deployment> --inventory <inventory.json>` to exercise both layouts in bulk. The report records fit, rotation, visible keys, and screenshots. Rendering evidence covers startup and may be a game menu or splash. A static menu is recorded separately from a blank or hung startup. Review cases that need input or further evidence before approving gameplay.

### Phoneky comparison and Asphalt 6 orientation

- Phoneky listings j4j152731 (Samsung Galaxy S II) and j4j149595 (S8000) reached their sound screens at a 480×800 framebuffer. Both were upside down in the observed desktop session. The site's Turn picture control corrected both, and keyboard input advanced to the main menus. The Bounce listing j4j37947 returned HTML instead of JAR bytes and the retry returned HTTP 403. The Phoneky packages were not verified against the Jarcade package hashes.
- Comparing the live Jarcade release source with the adaptive candidate using the same bundled bytes caught a lost orientation rule. The live profile rotated `asphalt_6_adrenalin_480x800_260848.jar` by 270°. The candidate had left it at 0° because it did not have a build-specific override. That exact JAR now retains 270° in the candidate. An unrelated build at the same resolution still starts at 0°.

### December 15: Adaptive playback beyond Test Lab

Public catalog, Ready previews, and installed uploads now share the adaptive player.
The exact Avengers JAR `the_avengers_touch_480x800_259321.jar` needs a 480×800
LCD plus 270° on both players. Do not infer rotation from 480×800 alone. Legacy
upright launches of known Gangstar Rio, Spider-Man Ultimate Power, High School
Hook Ups and World at Arms builds keep the same per-file rotation.
`ultimate_street_foot_320x240_187329.jar` uses the numeric 2/4/5/6/8 actions
for its D-pad; soft keys remain unchanged. Its existing desktop-only catalog
status is unchanged. Other builds retain their normal Java directional codes.
