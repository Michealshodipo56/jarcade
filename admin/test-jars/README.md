# Repository Test Lab intake

Add a reviewed Java ME archive here and register it in `/admin/repo-test-games.json`
with a unique ID, display name (up to 60 UTF-8 bytes), JAR path, SHA-256, verified
480x800 or 800x480 canvas, and `touch: true`. The queue accepts up to 50 files.
Keep the file contents immutable once queued.

When a signed-in super admin opens Test Lab on the production site, the page
verifies the archive's hash and submits it through the same server-scanned intake
as a regular JAR upload. It appears as a pending upload with the normal test and
review actions. No new credentials or Upload click are required. Nothing is
published automatically. Preview pages never import.

Each import uses a checksum-based upload filename to skip already existing
records. Same-browser tabs share an intake lock; do not open a new batch from
multiple devices at the same time. If an upload outcome cannot be confirmed,
check the live upload queue before retrying. Once the batch is verified, clear
its entries from the manifest so a later deletion cannot requeue them from a
different browser. The archive need not be removed. Only commit JARs that may be
served as static files: the Test Lab listing is admin-only, but repository JAR
URLs themselves are not private.
