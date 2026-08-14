# JARCADE — Game Download Rules

These rules define how we choose, download, and store J2ME game builds from the catalog (`file_index.json` and related indexes).

Each **game title** should have up to **two builds**:

| Version | Platform | Control | Orientation | Size |
|---------|----------|---------|-------------|------|
| **Mobile** | Phone / tablet | **Touch only** | Landscape first, portrait fallback | Largest available |
| **Desktop** | PC / browser | **Keyboard / mouse** (no touch required) | Landscape first, portrait fallback | Largest available |

---

## 1. Orientation — landscape always first

For **both** mobile and desktop builds:

1. **Prefer landscape** (width > height), e.g. `800×480`, `640×360`, `400×240`, `320×240`.
2. **Only if no landscape build exists** for that title → use **portrait** (height > width), e.g. `480×800`, `360×640`, `240×400`, `240×320`.

Landscape is the main objective for every device. Portrait is a fallback, never the first choice when a landscape build is available.

---

## 2. Resolution — largest available, then step down

Within the chosen orientation (landscape, or portrait only as fallback):

1. **Download the largest screen size available** for that title and control type.
2. If that exact size is **not** available → download the **next largest** size that is available.
3. Continue stepping down until a build is found or none remain.

**Example (landscape, touch):**

| Priority | Try size | Action |
|----------|----------|--------|
| 1 | 800×480 | Use if available |
| 2 | 640×360 | Use if 800×480 missing |
| 3 | 400×240 | Use if above missing |
| 4 | 320×240 | Use if above missing |
| … | … | Keep stepping down |

**Example (portrait fallback, touch):**

| Priority | Try size | Action |
|----------|----------|--------|
| 1 | 480×800 | Use if no landscape exists |
| 2 | 360×640 | Next largest portrait |
| 3 | 240×400 | Next largest portrait |
| … | … | Keep stepping down |

Size is taken from the filename, folder path, `resolution` field, or JAR path when possible.

Selection is implemented in `mobile_selection.py` and used by every downloader. Scoring order:

1. Landscape beats portrait
2. Larger screen beats smaller screen
3. Touch beats non-touch (mobile)

If a landscape build is later found for a title that only had portrait, **replace** the portrait file.

---

## 3. Two versions per game — touch and non-touch

Every game should ideally exist in **two variants**:

| Variant | Folder | Emulator | Input |
|---------|--------|----------|-------|
| **Mobile** | `games/mobile/` | `java/mobile.html` | Touch |
| **Desktop** | `games/desktop/` | `java/main.html` | Keyboard / keys |

**Download rules:**

- If **both** touch and non-touch builds exist → **download both**.
- If **only one** exists → **download the one that is available**.
- Do **not** skip a game entirely just because one variant is missing.

Touch vs non-touch is inferred from device hints (e.g. touch phones, S60v5, HD2, Xperia) and build metadata where possible. When unclear, prefer the build that matches the target variant (touch for mobile, key-driven for desktop).

---

## 4. One winner per title per variant

For each **game title** and each **variant** (mobile or desktop):

- Pick **one JAR only** — the best match after applying orientation, size, and touch rules.
- Do **not** keep multiple device-specific copies of the same game (e.g. HTC vs Samsung) unless they are genuinely different titles.
- If a **landscape** build is later found for a title that only had portrait → **replace** the portrait file with the landscape build.

---

## 5. Summary flow

```
For each game title in the catalog:

  For MOBILE (touch):
    1. Find all touch-capable builds
    2. Prefer landscape → else portrait
    3. Within orientation: largest resolution → next largest → …
    4. Download one winner → games/mobile/

  For DESKTOP (keyboard / no touch):
    1. Find all non-touch (or keyboard-oriented) builds
    2. Prefer landscape → else portrait
    3. Within orientation: largest resolution → next largest → …
    4. Download one winner → games/desktop/
```

---

## 6. Testing and launch

- **Mobile** and **desktop** are two versions of the **same game**, not two different games.
- Test page: **Play Mobile** → touch build; **Play Desktop** → keyboard build.
- Launch profile (`canvasSize`, rotation) should match the **native resolution** of the chosen JAR — do not force one global size for all games.

---

## 7. What we are not doing

- Rebuilding or recompiling JARs to a single screen size.
- Downloading every resolution variant of every game into storage.
- Treating portrait as equal to landscape when landscape exists.
- Using one build for both touch and desktop when separate builds are available.

---

*Last updated: 2026-08-14*
