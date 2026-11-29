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

## Admin rebuild handoff (29 November 2026)

**State:** The admin control room and matching API changes are pushed, but the new backend is **not running in production**. Keep task 1 unchecked until a database is available and end-to-end checks pass. The user explicitly deferred database work until a Jarcade Neon account is created. Do not ask to resume the paused Supabase project or proceed with a local PostgreSQL migration unless the user changes that decision. Age enforcement is out of scope by user request.

### Changes already pushed

- Frontend commit [e30fe318](https://github.com/Michealshodipo56/jarcade/commit/e30fe3188a3988dafd27a797925fbd10637897d5): rebuilt `admin/index.html` control room with `admin/control.js` and styles, legacy admin-page redirects, and updates to game listing and upload notification flows. Vercel frontend build succeeded; admin URL is https://jarcade.vercel.app/admin/.
- Backend commit [121cca15](https://github.com/Michealshodipo56/jarcade-backend/commit/121cca15ddc26b54ef2d627d359cfe61c19a7cda): admin role checks; game policies and moderation queues; test workflow and issues; bulk publication, notifications and email hooks; account controls, activity, and storage endpoints. Local Go tests and vet passed before deployment. These are implementation checks, **not** a verified live admin workflow.
- Review both commits and current branches before changing or redeploying anything; other commits may have landed since this note.

### Oracle deployment and rollback

- Oracle backend VM: `145.241.223.113` (backend account), SSH user `ubuntu`. Service `jarcade-backend.service` uses `/opt/jarcade-backend/bin/jarcade-backend`, working directory `/opt/jarcade-backend`, and environment file `/etc/jarcade-backend.env`. Never paste the environment file, service-role key, private SSH key, JWT secret, or database URL into chat or GitHub.
- The deployment bundle is `~/jarcade-oracle-release.tar.gz` on the VM and was extracted to `~/jarcade-oracle-release`. Its deployment script copied new source and binary into `/opt/jarcade-backend`, which is **not a Git checkout**. The Go compiler is not installed on the VM. Backup made by the deployment: `/opt/jarcade-backend/backups/admin-20261129T173125Z`.
- Starting the new binary produced HTTP 502 because it selected Supabase REST and the project hostname failed DNS lookup: the Supabase project is paused. The user restored the backed-up old binary; `systemctl is-active jarcade-backend.service` returned `active`. The copied new source files may remain in `/opt/jarcade-backend`, but the executable is the **old** one. Recheck service health before deployment. No successful production check of the new endpoints has occurred.
- `/etc/jarcade-backend.env` had `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `JARCADE_DATA_DIR` set; `DATABASE_URL` was absent at last check. Never overwrite the live binary before the new database is ready, migrated, backed up, and tested. Keep the known-good binary and a rollback path.

### Existing data to preserve

- The live server has `/opt/jarcade-backend/data/jarcade.db`, a SQLite database. Read-only inspection on 29 November found **one user and one favourite**. SQLite users columns: `id INTEGER, username TEXT, email TEXT, password_hash TEXT, created_at TEXT`; favourites: `id INTEGER, user_id INTEGER, game_name TEXT, game_img TEXT, play_onclick TEXT, created_at TEXT`. Both IDs are integers; the password hash begins `$2a$` (bcrypt). No personal values or passwords were exposed during inspection.
- The pushed backend expects PostgreSQL UUID user IDs, `display_name` instead of `username`, and favourites with `game_id`, `onclick`, and additional fields. Do **not** simply point the binary at an empty Neon database: the existing account, password hash, and favourite must be migrated with a verified ID mapping. Decide how to derive `game_id` from the old favourite without inventing a broken game link. Existing login tokens may need renewal after integer-to-UUID migration. Take a consistent SQLite backup including WAL data before moving anything.
- PostgreSQL base schema lives in backend `supabase/migrations/001_users.sql`; other migrations cover uploads, favourites, recent plays, and admin activity/settings. The PostgreSQL store creates several auxiliary tables on startup but assumes `users` already exists. Apply/verify all needed migrations against Neon before starting the new backend. Check repository schema and runtime expectations first.

### Resume after the user creates Jarcade Neon

1. Confirm the Neon project and connection details privately on the server. Prepare the PostgreSQL schema and a migration plan; do not disclose credentials. Back up SQLite with its WAL, and preserve the old binary and environment file.
2. Migrate the existing user with the same email, username-to-display-name, bcrypt hash, creation time, and a UUID; map the favourite to that UUID. Verify row counts and login against a non-public or controlled instance before cutover.
3. Set `DATABASE_URL` securely in `/etc/jarcade-backend.env`; review whether stale Supabase variables should be removed after PostgreSQL is verified. Deploy the pushed ARM64 backend or rebuild from the latest reviewed commit, then `sudo systemctl daemon-reload` if the unit changed and restart. Check `journalctl -u jarcade-backend.service`, API health, and `/api/catalog-policy`. On failure, restore the known-good binary and prior environment configuration.
4. End-to-end test admin vs. super-admin permissions; pending upload → test → issue/ready queue → reject or bulk publish; user notifications/email; public game visibility; game policy changes; user controls; storage and activity. Check browser/mobile navigation and live frontend API routing. Fix failures in the relevant repository, push, and only then check off task 1. Do not represent frontend deployment as proof that backend functionality is live.

