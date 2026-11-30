# Jarcade — TODO

Jarcade enables users to play JAR games directly in their browsers.

Complete these tasks in order, verify each before checking it off, and commit changes to the relevant repository.

- [ ] 1. Fix the admin dashboard (frontend and backend)
  - Repair game testing and preview, deletion, blocking/unblocking, approval and management.
  - Verify admin permissions and API integration.
- [ ] 2. Enable user game uploads (frontend and backend)
  - Support JAR submission, metadata and thumbnails, upload validation, safe isolated execution, moderation and submission status.
- [ ] 3. Improve game images
  - Replace inaccurate or low-quality thumbnails with appropriate game artwork and optimize image loading.
- [ ] 4. Improve UI/UX
  - Refine layout, navigation, game cards, player and responsive interfaces.
- [ ] 5. Verify platform functionality
  - Test authentication, search, browsing, playback, uploads, moderation and API integration; fix regressions.
- [ ] 6. Add more games
  - Add legally distributable JAR games with accurate metadata and test playback.
- [ ] 7. Fix responsive game sizing
  - Preserve game aspect ratios and fit the player to mobile, tablet and desktop screens; test controls and orientation.
- [ ] 8. Remove unnecessary files
  - Audit unused assets, obsolete code, dependencies and temporary files in both repositories; verify builds after cleanup.

## Repositories

- Frontend: https://github.com/Michealshodipo56/jarcade
- Backend: https://github.com/Michealshodipo56/jarcade-backend

This is the master checklist, maintained in the frontend repository.

## Neon cutover handoff (2026-11-30)

- Backend draft: https://github.com/Michealshodipo56/jarcade-backend/pull/1
- Frontend draft: https://github.com/Michealshodipo56/jarcade/pull/4
- `neon deploy` linked org `org-red-glitter-99614525`, project `purple-pine-34677401`, branch `production`; Postgres and Neon Auth variables were pulled locally. Never commit `.env.local` or put database credentials in the frontend.
- Neon production has the base `public.users` table, currently zero accounts. Oracle still runs the previous backend binary against the paused Supabase environment; its local SQLite database has one user and one favourite. Do not cut over to an empty database.
- The new backend includes a verified Neon JWT exchange and `neon/migrate_sqlite.py` to copy the legacy SQLite account and favourite. Back up SQLite using its online backup API, freeze writes for the final copy, run the migration with `DATABASE_URL_UNPOOLED`, then verify login and data on Oracle.
- The frontend includes a bundled Neon browser client, OTP verification and password reset screens, but `JARCADE_USE_NEON_AUTH` is deliberately false. Existing users must sign up on Neon Auth with their verified email to reclaim the migrated application account; their old password is not imported into Neon Auth. The Google/GitHub buttons are hidden in Neon mode until provider credentials are configured and those flows are tested.
- On 2026-11-30 the user approved the production Neon Auth change. The production branch now requires verified emails, sends OTPs on signup and unverified sign-in, revokes sessions on password reset, and uses the application name Jarcade. The frontend draft includes verification and reset code screens. Auth emails currently use Neon's shared sender; configure dedicated SMTP before general public launch.
- Local `npm run build` passed in both repos and `go test ./...` passed. Full live end-to-end testing remains pending: this workspace cannot reach Oracle SSH or the Neon database endpoint directly. Use the Termux/Oracle route, preserve the previous binary and environment for rollback, and verify health, existing account, favourites and admin permissions before enabling Neon on the site.
- The project-scoped Neon API key was shared in chat. Rotate it after setup; never add it to source or logs.

### Cutover progress (2026-11-30)

- The Oracle ARM64 release was transferred and checksum verified. The service was restarted on Neon; local `/api/health` returned `{"ok":true,"service":"jarcade-api"`. Rollback: `/opt/jarcade-backend/backups/neon-20261130T172343Z`.
- The final SQLite backup had 1 user and 1 favourite. The migration reported both copied; the Neon connector independently confirms 1 app user and 1 favourite. Neon Auth still has 0 identities. The frontend flag remains off.
- Verify public API health/catalog, legacy sign-in and favourite, then create and verify the intended owner identity in Neon Auth. The migrated account currently has role `User`, and it does not match the built-in owner allowlist; do not assume admin access is ready.
- A database credential was exposed in chat by an error message. Rotate the `neondb_owner` password and update the Oracle pooled URL once the service is otherwise verified.
