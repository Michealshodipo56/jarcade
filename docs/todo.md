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

## Neon cutover handoff (2026-12-01)

- Backend PR #1 and frontend PR #4 are merged. Backend main SHA `a85f9d0d42c4e0cb94b8283ed65be94fb62f3e74`; frontend main SHA `3d7ceeff22c88e1ec60144c6d604b4738d54e9b7`.
- Neon production project `purple-pine-34677401` has Postgres and Neon Auth. The final Oracle SQLite backup contained 1 user and 1 favourite; both were migrated and independently counted in Neon. Neon Auth still had 0 identities at the last check. The old bcrypt password cannot sign into Neon Auth until that user creates and verifies a Neon identity with the same email.
- Oracle service `jarcade-backend.service` runs the corrected ARM64 binary against Neon. `/etc/jarcade-backend.env` sets `PORT=8082`; port 8080 belongs to another server and returns 401. Public `https://jarcade-api.145-241-223-113.nip.io/api/health` and `/api/catalog-policy` returned HTTP 200. Rollback binary and configuration: `/opt/jarcade-backend/backups/neon-20261130T172343Z`; the additional pre-guard binary is `/opt/jarcade-backend/bin/jarcade-backend.before-admin-guard`.
- The backend security correction removed the hardcoded email-based superadmin grant. Roles must be assigned only after the intended owner's Neon identity is verified and linked; migrated account role is `User`. Test that `/api/admin/me` denies ordinary users and allows only the correct role.
- Frontend Vercel preview and production builds are Ready. The build stages static assets into `public/` and omits build files, Python scripts and Java certificate stores. `npm run build` passed locally; live `https://jarcade.vercel.app/login.html?neon=1&signup=1` renders the opt-in Neon signup. `JARCADE_USE_NEON_AUTH` remains false by default, so the public site keeps legacy login. The `?neon=1` flag persists only for that browser session; `?neon=0` clears it.
- Next: have the owner create a Neon account using the intended admin email, verify the email OTP and sign in through the opt-in UI; verify the backend token exchange and existing favourite. Identify that exact verified account before granting `Super Admin` in Postgres. Test moderation permissions with ordinary admin and user identities. Then enable Neon by default in a separate change only after full live end-to-end checks.
- Neon Auth currently uses its shared email sender; configure dedicated SMTP before general launch. A Neon DB password was exposed in an earlier chat error: rotate `neondb_owner` and update the Oracle pooled URL with service health verification. Rotate the project-scoped Neon API key shared in chat. Never commit credentials or put database secrets in the frontend.

## Admin ownership and game deletion (2026-12-07)

- The owner signed in with Google through Neon Auth. Their verified Neon identity is linked to one active Jarcade user. This specific user is now `Super Admin` in production Neon Postgres.
- Neon production has `public.protected_admin_account` seeded with that Jarcade user ID and a `protect_admin_account` trigger on `public.users`. The trigger blocks demotion, suspension, email reassignment, and deletion of the protected user, including attempts from another super admin. No user ID or database credentials are in the repository. Backend PR #2 records the idempotent schema in `neon/protect_owner.sql`. Seed a new environment only after verifying its intended owner's Neon identity.
- Frontend PR #13 adds a Delete button to the admin Game catalog for approved community uploads. The backend already has `DELETE /api/uploads/{id}/admin` restricted to super admins. Production Vercel build passed and the deployed script contains the action.
- [ ] Enable and live-test bundled game deletion. The admin screen and same-origin Vercel function commit deletion of a validated entry in `games/published.json` or `games/categories/*.json` and any unshared JAR/artwork in one GitHub commit. The function first verifies the caller's live Super Admin role with the Go API and requires a fine-grained `JARCADE_GITHUB_CONTENTS_TOKEN` Vercel secret limited to this repository's Contents read/write permission. Until this secret is configured, the action returns 503; no bundled game has been deleted. A successful commit triggers Vercel deployment; the current production alias changes only after that deploy is ready. Old immutable Vercel deployment URLs and externally hosted archives are outside this purge.
- [ ] Deploy and live-test backend PR #3 on Oracle. The code now reports storage deletion failures before deleting upload database rows, but the running Oracle binary has not yet been rebuilt. Until then, upload file deletion errors can still be ignored in production.
