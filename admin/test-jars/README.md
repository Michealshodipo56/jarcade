# Repository games in Test Lab

Place a JAR you are allowed to host in this directory, then add its metadata to `admin/repo-test-games.json` in the same commit. Check the exact build reaches real English gameplay, responds to touch, renders at its native dimensions, and is safe to host. Supported canvas sizes for these entries are 480×800 and 800×480.

Example entry (replace the digest with the exact file's lowercase SHA-256):
```json
{
  "id": "example",
  "name": "Example",
  "jar": "/admin/test-jars/example.jar",
  "sha256": "<64 lowercase hex characters>",
  "canvasSize": "480x800",
  "touch": true
}
```

Once the commit deploys, refresh Admin → Test Lab. There is no upload button or separate credential for this workflow. Press Play to check the digest and run the normal Jarcade safety scan before opening the emulator. The list does not publish anything and does not create an upload database record. Remove the entry to take it off Test Lab. Anyone with the direct URL can download a bundled JAR, so do not commit private or unverified games. Existing ZIP and individual uploads are unchanged.
