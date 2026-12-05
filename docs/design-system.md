# JARCADE Design System

> **Source of truth:** Extracted from `landing.css`, `dashboard.css`, `profile.css`, `notifications.html` (inline), `ui-enhancements.css`, and `index.css` in the Jarcade frontend (styles in `src/styles/`, pages in `src/pages/`, JavaScript in `src/scripts/`). Values below are what the codebase actually uses — do not invent new tokens when building new pages.

**Visual identity (one paragraph):** Jarcade is a dark, cinematic arcade UI: near-black void backgrounds (`#02040a`), soft cyan accents (`#38bdf8` → `#0ea5e9`), and Outfit + Bebas Neue typography. Surfaces sit on deep navy panels (`#070b14` / `#0b1220`) with hairline white borders. Primary actions are bright cyan→sky gradients with near-black label text (`#041018`). Motion is smooth and springy (`cubic-bezier(0.22, 1, 0.36, 1)`), with floating dust particles, subtle glows, and restrained hover lifts — never purple themes, cream paper looks, or flat white dashboards. App shell pages (dashboard, profile, notifications) share a fixed 225px sidebar + 60px glass header; the landing page is a framed full-bleed hero without that shell.

---

## Stylesheet layering (app pages)

Load in this order on shell pages:

1. `index.css` — base layout, sidebar structure, game cards, modals (legacy gold/blue accents remain in unscoped rules)
2. `ui-enhancements.css` — header chrome, toasts, confirm modal, motion helpers
3. `dashboard.css` — **canonical cyan redesign** scoped under `.dashboard-page` (overrides sidebar, header, cards)
4. Page CSS / inline (`profile.css`, notifications `<style>`)

**Usage rules:** New app pages must use `body class="dashboard-page …"`, include the particle canvas + vignette, and inherit dashboard tokens. Prefer cyan tokens under `.dashboard-page` over legacy gold (`#ffcc00`) / blue (`#007bff`) from `index.css` unless matching an unscoped legacy surface.

**Google Fonts (landing / profile / notifications):**

```html
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Outfit:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
```

Dashboard also loads Inter (`400;600;700;800`) for some legacy inputs.

---

## 1. Colors

### 1.1 Canonical CSS variables

#### Landing (`:root` in `landing.css`)

| Token | Value | Swatch / role |
|-------|-------|----------------|
| `--bg` | `#02040a` | `#02040a` — page background |
| `--text` | `#ffffff` | `#ffffff` — primary text |
| `--muted` | `rgba(255,255,255,0.72)` | Secondary / body support text |
| `--accent` | `#38bdf8` | `#38bdf8` — primary accent |
| `--accent-deep` | `#0ea5e9` | `#0ea5e9` — accent gradient end |
| `--accent-glow` | `rgba(56,189,248,0.55)` | Glow shadows |
| `--gold` | `#ffcc00` | `#ffcc00` — secondary highlight / stars |
| `--header-h` | `88px` | Landing header height |
| `--ease` | `cubic-bezier(0.22, 1, 0.36, 1)` | Default motion |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Entrance motion |
| `--frame` | `14px` (`8px` ≤900px) | Landing frame inset |

#### Dashboard / profile / notifications (`.dashboard-page` in `dashboard.css`)

| Token | Value | Swatch / role |
|-------|-------|----------------|
| `--bg` | `#02040a` | `#02040a` — page background |
| `--panel` | `#070b14` | `#070b14` — cards, notif rows |
| `--panel-2` | `#0b1220` | `#0b1220` — elevated / hover surfaces |
| `--text` | `#ffffff` | `#ffffff` — primary text |
| `--muted` | `rgba(255,255,255,0.65)` | Secondary text (slightly dimmer than landing) |
| `--accent` | `#38bdf8` | `#38bdf8` — links, active UI, icons |
| `--accent-deep` | `#0ea5e9` | `#0ea5e9` — gradient end |
| `--accent-soft` | `rgba(56,189,248,0.16)` | Soft fills (nav hover, tabs) |
| `--accent-glow` | `rgba(56,189,248,0.45)` | Glow (dimmer than landing) |
| `--gold` | `#ffcc00` | `#ffcc00` — stars / warm particle |
| `--border` | `rgba(255,255,255,0.08)` | Default borders |
| `--sidebar-w` | `225px` | Sidebar width |
| `--header-h` | `60px` | App header height |

### 1.2 Semantic color map (recommended names for new work)

Map existing values to semantic names when writing new CSS — use the **actual hex/rgba**, not invented shades:

| Semantic name | Actual value | Use for |
|---------------|--------------|---------|
| `--color-background` | `#02040a` | Page / void |
| `--color-card` | `#070b14` | Panels, list rows |
| `--color-card-elevated` | `#0b1220` | Hover / secondary panels |
| `--color-primary` | `#38bdf8` | Accent UI |
| `--color-primary-deep` | `#0ea5e9` | CTA gradient end |
| `--color-primary-soft` | `rgba(56,189,248,0.16)` | Soft fills |
| `--color-text` | `#ffffff` | Headings, strong text |
| `--color-text-muted` | `rgba(255,255,255,0.65)` (app) / `0.72` (landing) | Supporting copy |
| `--color-border` | `rgba(255,255,255,0.08)` | Dividers, card edges |
| `--color-on-cta` | `#041018` | Text on cyan gradient buttons |
| `--color-cta-mid` | `#7dd3fc` | `#7dd3fc` — CTA mid stop |
| `--color-cta-light` | `#a5e9ff` | `#a5e9ff` — CTA highlight stop |
| `--color-danger` | `#ff4444` | `#ff4444` — notif unread badge |
| `--color-success` | `#34d399` | `#34d399` — online dot |
| `--color-fav` | related `rgba(255,77,109,…)` | Favourites heart |
| `--color-gold` | `#ffcc00` | Rank stars, warm accents |

### 1.3 Hardcoded colors used in focus pages (by role)

**Backgrounds:** `#02040a`, `#070b14`, `#0b1220`, `rgba(4,8,16,0.78)` (header glass), `rgba(12,18,32,0.85)` (game cards), `rgba(8,12,22,0.94)` (online pill), `rgba(0,0,0,0.25–0.92)` (scrims / modals)

**Text:** `#ffffff`, `#041018` (on CTA), `rgba(255,255,255,0.42|0.48|0.55|0.65|0.7|0.72|0.88|0.9)`

**Borders:** `rgba(255,255,255,0.08|0.1|0.14|0.16|0.35|0.55|0.7|0.75)`, `rgba(56,189,248,0.2–0.5)`, dashed `rgba(56,189,248,0.35)`

**Buttons / CTAs:** gradient `#a5e9ff → #7dd3fc → #38bdf8 → #0ea5e9`; shadows `rgba(14,165,233,0.35–0.55)`, `rgba(56,189,248,0.22–0.38)`

**Hover fills:** `rgba(56,189,248,0.06|0.1|0.12)`, `rgba(255,255,255,0.04|0.06|0.08|0.1)`

**Status:** `#ff4444` / `#ef4444` (badge), `#34d399` (online), `#ffcc00` (star)

**Legacy (still in `index.css` / `ui-enhancements.css`, avoid on new cyan pages):** `#007bff`, `#0044ff`, gold CTA styles on unscoped `.header-login-btn`

**Usage rules:**
- Always start from `--bg` / `--panel` / `--accent` — do not introduce purple, cream, or flat gray themes.
- CTA label text is always `#041018`, never white on the cyan gradient.
- Borders default to `--border`; use cyan-tinted borders only for active/hover/focus.
- Unread / soft highlights use very light lifts (`rgba(255,255,255,0.035–0.06)`), not loud fills.

---

## 2. Typography

### 2.1 Families

| Family | Where used |
|--------|------------|
| `"Outfit", system-ui, sans-serif` | Body UI — landing, `.dashboard-page`, profile, notifications |
| `"Bebas Neue", "Outfit", sans-serif` | Display titles — hero, slide titles, profile name, notif page title, avatar initials |
| `'Inter', Arial, sans-serif` | Legacy `body` in `index.css`; some search inputs |
| `'Dynamix'` (`dynamix/Dynamix.ttf`) | Special display / loader contexts |
| `'Orbitron'` (imported in `ui-enhancements.css`) | Some enhancement / loader chrome |
| `'Courier New', monospace` | Info modal HUD text |

### 2.2 Weights in use

`300`, `400`, `500`, `600`, `700`, `800`, `900` (900 mainly on dense HUD / play buttons)

### 2.3 Sizes & roles (exact values from CSS)

| Role | Size | Weight | Letter-spacing | Transform | Line-height | Example |
|------|------|--------|----------------|-----------|-------------|---------|
| Landing brand | `1.55rem` (`1.3rem` @560px) | 400 | `0.12em` | — | — | Header brand |
| Landing hero title | `clamp(3.2rem, 8.5vw, 6.4rem)` | 400 | `0.02em` | `uppercase` | `0.92` | `.hero-title` |
| Landing nav | `0.78rem` | 600 | `0.14em` | `uppercase` | — | `.header-nav a` |
| Primary CTA | `0.92rem` (sm `0.85rem`) | 800 | `0.1em` | `uppercase` | — | `.btn-cta` |
| Sign-in / header login | `0.78rem` | 700 | `0.12em` | `uppercase` | — | `.btn-signin`, `.header-login-btn` |
| Ghost button | `0.85rem` | 700 | `0.08em` | `uppercase` | — | `.btn-ghost` |
| Slide title | `clamp(2rem, 4.2vw, 3.4rem)` | 400 | `0.04em` | — | `0.95` | Slideshow |
| Slide / promo CTA | `0.78rem` | 800 | `0.08em` / `0.04em` | `uppercase` | — | `.slide-cta`, `.dash-promo-btn` |
| Section title | `1.15rem` | 800 | — | — | — | Section heads |
| Game name (base) | `1.2em` | 800 | `0.5px` | — | — | `.game .name` |
| Game name (trending) | `0.82rem` | — | — | — | — | Trending cards |
| Profile name | `clamp(2rem, 3.2vw, 2.7rem)` | 400 | `0.04em` | — | `1` | `.profile-name` |
| Profile bio | `0.95rem` | 400 | — | — | `1.5` | `.profile-bio` |
| Profile / notif page title | `clamp(1.9rem–2.7rem)` Bebas | 400 | `0.04em` | — | `1` | Headings |
| Stat label | `0.7rem` | 600 | `0.06em` | `uppercase` | — | `.profile-stat-label` |
| Tab / filter | `0.84–0.88rem` | 600–700 | `0.03em` | — | — | Tabs |
| Notif body | `0.9rem` | 400 | — | — | `1.45` | `.notif-text` |
| Notif group label | `0.72rem` | 700 | `0.12em` | `uppercase` | — | Today / Yesterday |
| Caption / meta | `0.7–0.75rem` | — | — | — | — | Timestamps |
| Search input | `0.875rem` | — | — | — | — | Header search |

### 2.4 Text-transform patterns

- **Uppercase + tracking:** CTAs, nav labels, sign-in, stat labels, notif group labels, profile buttons
- **Bebas display:** titles stay title-case visually via font; landing hero title is explicitly `uppercase`

**Usage rules:**
- Body copy = Outfit. Big titles = Bebas Neue.
- Buttons that are primary/ghost marketing actions use uppercase + `letter-spacing` `0.08em–0.12em` + weight `700–800`.
- Do not use Inter for new cyan-page UI chrome; Outfit is the system face.

---

## 3. Spacing

### 3.1 Layout tokens

| Token | Value | Use |
|-------|-------|-----|
| `--sidebar-w` | `225px` | Sidebar + header `left` offset |
| `--header-h` | `60px` (app) / `88px` (landing) | Fixed header |
| Mobile header | `56px` | Narrow viewports |
| Mobile drawer width | `250px` | Off-canvas sidebar |
| Landing `--frame` | `14px` / `8px` | Outer cinematic inset |

### 3.2 Repeated spacing scale (observed)

`4px`, `6px`, `7px`, `8px`, `9px`, `10px`, `11px`, `12px`, `14px`, `16px`, `18px`, `20px`, `22px`, `24px`, `26px`, `28px`, `30px`, `32px`, `34px`, `36px`, `48px`  
Rem counterparts: `0.4rem`–`1.35rem`, `1.25rem`, `3.5rem`

**No strict 4px/8px grid is enforced**, but values cluster on **even pixels** and **~8px steps**.

### 3.3 Common patterns

| Pattern | Value |
|---------|--------|
| Main content pad (dashboard) | `16px 18px 36px 10px` |
| Main with header | `padding-top: calc(var(--header-h) + 12px)` |
| Profile main | `18px 22px 48px` |
| Notif page main | `1.25rem 1.25rem 3.5rem`; `max-width: 720px` |
| Sidebar link pad | `12px 16px` |
| Logo pad | `15px 15px 18px` (dashboard override) |
| Section nav gap | `6px` (dash) / `8px` (base) |
| Promo card | margin `14px` sides, `18px` bottom; pad `16px` |
| Profile hero body | `28px 30px 26px` |
| Card / row gaps | `8px`–`22px` |
| CTA pad | `16px 34px` (primary), `14px 28px` (ghost/sm), `12px 22px` (slide/profile) |

**Usage rules:** Keep main columns comfortable — do not crush content against the sidebar. Prefer existing padding sets above inventing new ones (e.g. reuse `12px 16px` for nav items, `14px` radius companions with `11–16px` pad on buttons).

---

## 4. Border & radius

### 4.1 Border-radius (exact, with typical use)

| Radius | Used on |
|--------|---------|
| `2px` | Rail, underline accents |
| `4px`–`6px` | Small chips |
| `8px`–`11px` | Compact controls, promo btn `11px` |
| `10px` | Sign-in, notif thumb, mark-all |
| `12px` | CTA, ghost, sidebar links, slide CTA |
| `14px` | Search (dash), profile tabs/btns, notif rows, info modal |
| `16px` | Game cards (dash), empty states, toast |
| `18px` | Landing frame, confirm modal, empty cards |
| `20px` | Base `.game`, profile avatar |
| `22px` | Profile hero, slideshow (mobile `16px`) |
| `24px` | Some modals |
| `50%` / `999px` | Icon buttons, online pill, scrollbar thumb |

### 4.2 Borders

- Default: `1px solid var(--border)` or `rgba(255,255,255,0.08–0.16)`
- Strong outline controls: `1px solid rgba(255,255,255,0.7–0.75)`
- Active / focus cyan: `1px solid rgba(56,189,248,0.2–0.5)`
- Dashed: `1px dashed rgba(56,189,248,0.35)` (upload link, empty/see-more)
- Avatar: `3px solid rgba(255,255,255,0.9)` (profile); header avatar `2px`

### 4.3 Box-shadows (patterns actually used)

```text
Depth:     0 8–24px rgba(0,0,0,0.3–0.55)
Cyan glow: 0 0 12–36px rgba(56,189,248,0.12–0.35)
CTA:       0 4–12px rgba(14,165,233,0.35–0.55), optional 0 0 48–60px cyan bloom
Focus:     0 0 0 3px rgba(56,189,248,0.14)
Landing frame inset: inset 0 1px 0 rgba(255,255,255,0.12), 0 0 0 10px rgba(0,0,0,0.45)
Pinned notif: inset 3px 0 0 var(--accent)
```

**Usage rules:** Prefer `14px`–`16px` radius for interactive lists/cards on app pages; `12px` for CTAs; `50%` for icon-only header controls. Pair borders with soft shadows — avoid heavy multi-layer neumorphism.

---

## 5. Components

### 5.1 Primary CTA (cyan gradient)

**HTML**

```html
<a href="dashboard.html" class="btn-cta">
  <span class="btn-cta-glow" aria-hidden="true"></span>
  <span class="btn-cta-label">Enter Arcade</span>
</a>
```

**CSS (from `landing.css`)**

```css
.btn-cta {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 16px 34px;
  border-radius: 12px;
  font-size: 0.92rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #041018;
  background: linear-gradient(135deg, #a5e9ff 0%, #7dd3fc 28%, var(--accent) 55%, var(--accent-deep) 100%);
  overflow: hidden;
  isolation: isolate;
  box-shadow:
    0 4px 24px rgba(14, 165, 233, 0.35),
    0 0 48px rgba(56, 189, 248, 0.22);
  transition: transform 0.3s var(--ease), filter 0.3s ease, box-shadow 0.3s ease;
}
.btn-cta:hover {
  transform: translateY(-2px) scale(1.02);
  filter: brightness(1.06);
  box-shadow:
    0 6px 32px rgba(14, 165, 233, 0.5),
    0 0 60px rgba(56, 189, 248, 0.38);
}
.btn-cta:active { transform: scale(0.98); }
.btn-cta--sm { padding: 14px 28px; font-size: 0.85rem; }
```

**App equivalents (same gradient language):** `.slide-cta`, `.dash-promo-btn`, `.profile-btn-primary`, `.dash-add-btn`, `.dash-more-btn`

**Usage rules:** One primary CTA per section. Always `#041018` text. Use `--sm` in dense footers/sidebars.

---

### 5.2 Ghost / outline buttons

**HTML**

```html
<a href="games.html" class="btn-ghost">Explore Games</a>
```

**CSS**

```css
.btn-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 14px 28px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  transition: background 0.25s ease, border-color 0.25s ease;
}
.btn-ghost:hover {
  background: rgba(255, 255, 255, 0.06);
  border-color: #fff;
}
```

**Sign-in / header login (stronger outline)**

```css
/* .btn-signin / .dashboard-page .header-login-btn */
padding: 10px 22px; /* header login often 9px 18px */
border: 1px solid rgba(255, 255, 255, 0.75);
border-radius: 10px;
font-size: 0.78rem;
font-weight: 700;
letter-spacing: 0.12em;
text-transform: uppercase;
background: transparent;
color: #fff;
```

Hover: `background: rgba(255,255,255,0.08)`; `border-color: #fff`; `translateY(-1px)`; soft white glow.

**Profile ghost:** `.profile-btn-ghost` — `rgba(0,0,0,0.25)` fill, `1px solid rgba(255,255,255,0.7)`, radius `14px`.

---

### 5.3 Header notification button

**HTML**

```html
<a href="notifications.html" class="header-notif-btn" id="headerNotifBtn" aria-label="Notifications">
  <i class="fa-solid fa-bell"></i>
  <span class="notif-badge"></span>
</a>
```

**CSS (`ui-enhancements.css` + dash hover)**

```css
.header-notif-btn {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.7);
  font-size: 0.9em;
  text-decoration: none;
}
.header-notif-btn.has-unread .notif-badge { display: block; }
.header-notif-btn .notif-badge {
  position: absolute; top: 6px; right: 6px;
  width: 7px; height: 7px; border-radius: 50%;
  background: #ff4444; border: 1.5px solid #06060c;
  display: none;
  animation: pulseBadge 1.8s ease-in-out infinite;
}
```

**JS behaviour:** `notif-inbox.js` toggles `.has-unread` from localStorage; visiting notifications marks all read (clears badge). Hidden when logged out (`body:not([data-logged-in="true"]) .header-notif-btn { display: none }`).

---

### 5.4 Sidebar nav

**HTML**

```html
<nav class="section">
  <a href="dashboard.html" class="sc active home-link">
    <i class="fa-solid fa-house"></i><span>Home</span>
  </a>
  <a href="upload.html" class="sc upload-link">
    <i class="fa-solid fa-cloud-arrow-up"></i><span>Upload Game</span>
  </a>
</nav>
```

**Base (`.sc` in `index.css`)**

```css
.sc {
  display: flex;
  align-items: center;
  gap: 1em;
  padding: 12px 16px;
  border-radius: 12px;
  text-decoration: none;
  color: white;
  transition: all 0.3s ease;
  font-weight: 500;
}
```

**Dashboard overrides:** color `rgba(255,255,255,0.72)`; hover `--accent-soft` + slight `translateX(2px)`; **active:**

```css
.dashboard-page .sc.active {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.32), rgba(14, 165, 233, 0.18)) !important;
  color: #fff !important;
  border-color: rgba(56, 189, 248, 0.35);
  box-shadow: 0 8px 24px rgba(56, 189, 248, 0.18);
}
```

Upload link uses dashed cyan border treatment under dash styles.

**Sidebar shell:** fixed `225px`; dark panel under `.dashboard-page` (overrides legacy yellow→blue gradient from `index.css`). Logo: `images/logo.webp`.

---

### 5.5 Game cards

**HTML**

```html
<div class="game">
  <div class="game-img-div">
    <img loading="lazy" src="images/game5.jpg" alt="…">
    <div class="play-overlay"><i class="fa-solid fa-gamepad"></i></div>
  </div>
  <div class="game-text">
    <div class="name">PES 2020</div>
  </div>
</div>
```

**Base (`index.css`):** width `16em`; radius `20px`; bg `rgba(18,18,26,0.75)`; border `1px solid rgba(255,255,255,0.08)`; hover `translateY(-8px) scale(1.02)`.

**Dashboard trending (`dashboard.css`):**

```css
.dashboard-page .trending-scroll .game {
  width: 150px;
  border-radius: 16px;
  background: rgba(12, 18, 32, 0.85);
  border: 1px solid var(--border);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.3);
  transition: transform 0.35s var(--ease), border-color 0.3s ease, box-shadow 0.35s ease;
}
.dashboard-page .trending-scroll .game:hover:not(:has(.card-rating:hover)) {
  transform: translateY(-4px);
  border-color: rgba(56, 189, 248, 0.4);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.4), 0 0 22px rgba(56, 189, 248, 0.15);
}
```

Image area height `150px`; name `0.82rem`. Play overlay icon uses `--accent` + cyan drop-shadow.

**See-more / empty-ish card:** dashed cyan border, `rgba(56,189,248,0.06)` fill, radius `16px`.

---

### 5.6 Inputs / search

**HTML**

```html
<div class="header-search-wrap" id="headerSearchWrap">
  <i class="fa-solid fa-magnifying-glass header-search-icon"></i>
  <input
    id="headerSearchInput"
    class="header-search-input home-search-input"
    type="search"
    placeholder="Search games..."
    aria-label="Search games"
    autocomplete="off"
  >
</div>
```

**Dashboard treatment:** background `rgba(255,255,255,0.04)`; border `var(--border)`; radius `14px`; max-width about `420px`; focus uses cyan border + `0 0 0 3px rgba(56,189,248,0.14)`.

**Usage rules:** No harsh gold focus rings on new `.dashboard-page` surfaces — use cyan focus. Mobile `<430px` shows `.header-search-toggle` (38×38 circle) instead of always-visible field.

**Error states:** Not systematically defined on these four pages; auth/login forms live in `login.css` (separate). When adding errors, stay within existing red tokens (`#f87171` / `#ef4444` / `#ff4444`) already present in the project.

---

### 5.7 Profile tabs

**HTML**

```html
<nav class="profile-tabs" role="tablist" aria-label="Profile sections">
  <button type="button" class="profile-tab is-active" role="tab" data-tab="games">Games</button>
  <button type="button" class="profile-tab" role="tab" data-tab="favourites">Favourites</button>
</nav>
```

**CSS (`profile.css`)**

```css
.profile-tab {
  border: 1px solid transparent;
  background: transparent;
  color: rgba(255, 255, 255, 0.55);
  font-size: 0.84rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  padding: 11px 20px;
  border-radius: 14px;
}
.profile-tab.is-active {
  color: #fff;
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.55);
  box-shadow:
    0 0 0 1px rgba(56, 189, 248, 0.25),
    0 0 20px rgba(56, 189, 248, 0.2);
}
```

**JS:** `profile.js` toggles `.is-active` / `aria-selected` and `[hidden]` on `.profile-panel`.

---

### 5.8 Notification filters & rows

**HTML (structure)**

```html
<div class="notif-filters" role="tablist">
  <button type="button" class="notif-filter is-active" data-filter="all">All</button>
  <button type="button" class="notif-filter" data-filter="games">Games</button>
  <button type="button" class="notif-filter" data-filter="system">System</button>
</div>

<button type="button" class="notif-row is-unread is-pinned notif-type-welcome" data-id="…" data-href="…">
  <div class="notif-avatar is-system"><img src="images/icon.webp" alt="jarcade"></div>
  <div class="notif-body">
    <p class="notif-text">…</p>
    <div class="notif-meta"><i class="fa-solid fa-hand-sparkles notif-type-icon"></i><span>1 hour ago</span></div>
  </div>
</button>
```

**Key CSS (inline in `notifications.html`):**

| Class | Props |
|-------|--------|
| `.notif-row` | flex; pad `0.85rem 0.95rem`; radius `14px`; bg `var(--panel)`; border `var(--border)` |
| `.notif-row.is-unread` | bg `rgba(255,255,255,0.035)`; `6px` accent dot |
| `.notif-row.is-pinned` | cyan gradient wash; `inset 3px 0 0 var(--accent)` |
| `.notif-avatar` | `44×44` circle; cyan tint border |
| `.notif-thumb` | `52×52`; radius `10px` |
| `.notif-filter.is-active` | color `var(--accent)`; `2px` gradient underline |
| `.notif-mark-all` | pad `0.45rem 0.85rem`; radius `10px`; muted → cyan hover |

**JS:** `notif-inbox.js` + page script — filter tabs, mark read on click/navigate, mark-all, prune read items after 7 days (`readAt`).

---

### 5.9 Badges & tags

| Element | Spec |
|---------|------|
| Notif unread badge | `7×7` circle `#ff4444`, border `#06060c` |
| Online pill | radius `999px`; pad `5px 12px`; bg `rgba(8,12,22,0.94)`; dot `#34d399` |
| Slideshow badge | cyan soft chip on slides (dash) |
| Profile verified | `fa-circle-check` in `#38bdf8` + drop-shadow |

---

### 5.10 Modals / overlays

| Class | Spec |
|-------|------|
| `.confirm-modal` | z-index ~`28000`; panel radius `18px`; width `min(420px,100%)`; ghost + danger buttons |
| `.page-transition-overlay` | z ~`30000`; `rgba(0,0,0,0.92)` + ghost loader |
| `#game-loader-overlay` | z `99999`; dash scrim `rgba(2,4,10,0.92)` |
| `.modal` / `.modal-content` | Full-screen dim; content max-width `450px`; radius up to `24px` |
| `.info-modal-content` | HUD; max-width `870px`; radius `14px` |
| `.toast` | Glass; radius `16px`; top-right stack |

**JS:** `ui-shell.js` — `JarcadeUI.navigateWithLoader`, `showConfirm`; `notifications.js` — toast API (separate from inbox).

---

### 5.11 Empty states

**Profile**

```html
<div class="profile-empty">…</div>
<!-- or dashed card -->
<div class="profile-empty-card">…</div>
```

Pad ~`48px 16px`; muted text; dashed cyan card radius `18px`; max-width ~`420px`.

**Notifications**

```html
<div class="notif-empty is-visible">
  <div class="notif-empty-icon"><i class="fa-regular fa-bell-slash"></i></div>
  <p>No notifications yet — follow some players to see their uploads here</p>
</div>
```

Dashed border; radius `16px`; icon circle `64px`.

**Usage rules:** Empty states are centered, quiet, one short sentence — no multi-card dashboards inside the empty region.

---

### 5.12 Ambient page chrome (required on app pages)

```html
<body class="dashboard-page profile-page"> <!-- or notif-page -->
  <canvas id="dashParticleCanvas" class="dash-particle-canvas" aria-hidden="true"></canvas>
  <div class="dash-vignette" aria-hidden="true"></div>
  <div class="dash-frame" aria-hidden="true"></div>
  …
</body>
```

```js
JarcadeDashParticles.init('dashParticleCanvas');
document.body.classList.add('is-ready'); // fades particles in
```

Vignette: cyan radial top + faint gold radial bottom (`dashboard.css`).

---

## 6. Layout

| Item | Value |
|------|--------|
| Sidebar | `225px` fixed; header `left: var(--sidebar-w)` |
| App header | height `60px`; glass `rgba(4,8,16,0.78)` + `blur(18px)` |
| Landing header | `88px` |
| Landing frame | fixed inset `10px`, radius `18px` |
| Landing hero grid | `minmax(0,1fr) minmax(320px,1fr)` |
| Spotlight grid | `repeat(4, 1fr)` → `2` @1100px → stacked @560px |
| Trending | CSS grid; `grid-auto-columns: 150px`; `2` rows |
| Profile grid | `repeat(auto-fill, minmax(240px, 1fr))`; gap `20px` |
| Notif content | `max-width: 720px` centered |
| Footer inner (landing) | `max-width: 860px` |
| Deck | `min(100%, 330px)` × `400px`; stage `min(100%, 480px)` |

### Breakpoints observed

`1600`, `1100`, `960`, `900`, `850`, `700`, `680`, `560`, `520`, `430`, `420`, `400` (px), plus `prefers-reduced-motion: reduce`.

**Usage rules:** New shell pages = sidebar + `main.main-with-header`. Landing pages = no sidebar; use framed full-bleed hero. Respect `prefers-reduced-motion` (disable particle/bloom animations).

---

## 7. Iconography

- **Library:** Font Awesome Kit — `https://kit.fontawesome.com/5a3281998b.js` (`defer`, `crossorigin="anonymous"`)
- **Implementation:** `<i class="fa-solid …">` / `fa-regular` (not SVG sprites on app pages). Landing also uses **inline SVG** for scroll ring / store badge art.
- **Common icons:** `fa-bars`, `fa-magnifying-glass`, `fa-bell`, `fa-bell-slash`, `fa-heart`, `fa-house`, `fa-gamepad`, `fa-circle-question`, `fa-gear`, `fa-cloud-arrow-up`, `fa-users`, `fa-rss`, `fa-right-to-bracket`, `fa-right-from-bracket`, `fa-chevron-down|left|right`, `fa-pen`, `fa-star`, `fa-circle-check`, `fa-hand-sparkles`, `fa-plus`, `fa-sliders`

### Icon sizes in use

| Context | Size |
|---------|------|
| Sidebar icons | ~`1.1em`; slot width ~`24px` |
| Header bell / search toggle | `0.9em` / `0.88em` in `38×38` hit target |
| Menu button | `1.15em` in ~`44×44` |
| Play overlay | `3.5em` (base) |
| Category tiles | `1.2em` (dash) |
| Notif type meta | `0.7rem` |
| Notif empty | `1.45rem` in `64px` circle |

**Usage rules:** Prefer `fa-solid` for nav/actions. Keep header icon buttons at `38×38`. Color icons with muted white or `--accent` on hover — not gold on cyan pages.

---

## 8. Animation & transitions

### 8.1 Easing tokens

```css
--ease: cubic-bezier(0.22, 1, 0.36, 1);
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);
```

Also used: `cubic-bezier(0.175, 0.885, 0.32, 1.275)` (legacy card spring), standard `ease`.

### 8.2 Typical durations

| Pattern | Duration |
|---------|----------|
| Control hover | `0.2s`–`0.3s` |
| CTA hover | `0.3s` |
| Entrance blocks | `0.7s` `var(--ease-out)` |
| Particle fade-in | `1.1s` |
| Slideshow crossfade | ~`0.85s` |
| Badge pulse | `1.8s` infinite |
| CTA bloom | `2.8s` infinite |

### 8.3 Hover motion language

- Buttons: `translateY(-1px|-2px)`, sometimes `scale(1.02)`; active `scale(0.98)`
- Cards: `translateY(-4px)` (dash) or `-8px` + `scale(1.02)` (base)
- Nav links: slight `translateX(2px)`
- Icon circles: `scale(1.08)` (notif btn in ui-enhancements)
- Filter: `brightness(1.05–1.06)` on CTAs

### 8.4 Keyframes (canonical excerpts)

```css
@keyframes dashPulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}
@keyframes slideFill {
  from { width: 0; }
  to { width: 100%; }
}
@keyframes pulseBadge {
  0%, 100% { box-shadow: 0 0 0 0 rgba(255, 68, 68, 0.6); }
  50% { box-shadow: 0 0 0 4px rgba(255, 68, 68, 0); }
}
@keyframes ctaBloom {
  0%, 100% { opacity: 0.55; transform: scale(0.92); }
  50% { opacity: 1; transform: scale(1.08); }
}
@keyframes railTravel {
  0%   { top: 0%; opacity: 0.55; }
  15%  { opacity: 1; }
  50%  { top: 72%; opacity: 1; }
  85%  { opacity: 1; }
  100% { top: 0%; opacity: 0.55; }
}
@keyframes bgDrift {
  from { transform: translate3d(var(--parallax-x), var(--parallax-y), 0) scale(1.06); }
  to   { transform: translate3d(calc(var(--parallax-x) - 1.2%), calc(var(--parallax-y) + 0.6%), 0) scale(1.1); }
}
```

Also present in `ui-enhancements.css` / `index.css`: `pageEntrance`, `toastIn`/`toastOut`, `modalPop`, `subtleFloat`, `logoGlow`, etc.

**Particles:** `dash-particles.js` — cyan `#7dd3fc` / warm gold `#ffcc00` dust; ~64 particles (36 on coarse pointers); paused when `document.hidden` or `prefers-reduced-motion`.

**Usage rules:** Prefer `--ease` for interactive hovers and `--ease-out` for mount entrances. Gate infinite animations behind `prefers-reduced-motion`. Add `is-ready` on `body` after init so opacity transitions can fire.

---

## 9. Images & assets

| Asset | Used on |
|-------|---------|
| `images/icon.webp` | Favicon; system notification avatar |
| `images/logo.webp` | Sidebar / footer brand mark |
| `images/landing-background.webp` | Landing `.landing-bg`; profile hero background |
| `images/background.webp` | Legacy `body::before` ambient (disabled under `.dashboard-page::before { display: none }`) |
| `images/puzzle-image.webp` | Login page (`login.css`) |
| `images/game1…game10` `.jpg` / `.png` / `.webp` | Slideshow, deck, game cards, notif thumbs |
| `dynamix/Dynamix.ttf` | Dynamix face |
| External Amazon image URLs | Some dashboard game thumbs |

### Image treatment patterns

| Pattern | Spec |
|---------|------|
| Cover art | `object-fit: cover` |
| Profile hero | `object-fit: cover`; `object-position: center 28%`; `scale(1.06)`; `saturate(1.08) brightness(0.68)` + multi-stop dark/cyan scrim |
| Landing bg | parallax + `bgDrift`; framed |
| System avatar | `object-fit: contain` inside padded circle |
| Game thumbs | square crop in card / `52×52` notif thumb |
| Logo in sidebar | `.logo-img` constrained in logo block |

**Usage rules:** Prefer local `images/` assets. Hero photography always sits under a dark scrim so Outfit/Bebas type stays readable. System UI chrome uses `icon.webp`; wordmark logo is for sidebar/footer only.

---

## 10. Naming conventions

### CSS classes

- **Kebab-case** everywhere: `header-notif-btn`, `profile-tab`, `notif-row`
- **Surface prefixes:** `landing-*`, `dash-*`, `header-*`, `profile-*`, `notif-*`, `deck-*`, `info-*`
- **BEM-ish blocks:** `confirm-modal__panel`, `toast__icon`, `btn-cta--sm`, `confirm-modal__btn--danger`
- **State classes:** `is-active`, `is-ready`, `is-unread`, `is-pinned`, `is-visible`, `is-in`, `has-unread`, `active`, `show`
- **Short legacy:** `.sc` (sidebar link), `.hr`, `.game`, `.scroll`, `.type`

### Files

- Page: `name.html` + optional `name.css` / `name.js` (e.g. `profile.html`, `profile.css`, `profile.js`)
- Shared: `dashboard.css`, `ui-enhancements.css`, `index.css`, `notif-inbox.js`, `dash-particles.js`
- Assets: `images/*.webp|jpg|png`, lowercase / kebab or simple names (`landing-background.webp`)

### IDs vs classes

- **IDs** for unique shell hooks and JS: `#site-header`, `#headerNotifBtn`, `#sidebar`, `#dashParticleCanvas`, `#notifFeed`
- **Classes** for styling and reusable structure
- **data-\*** for behaviour: `data-logged-in`, `data-tab`, `data-filter`, `data-id`, `data-href`, `data-empty`, `data-stack`, `data-tone`, `data-anim`

**Usage rules:** New components should use a page/prefix kebab namespace (`settings-row`, not `settingsRow`). States prefer `is-*`. Do not introduce Tailwind utility classes — this codebase is hand-written CSS.

---

## 11. New page checklist (match existing pages)

1. `body.dashboard-page` + page modifier class  
2. Fonts: Bebas Neue + Outfit  
3. CSS: `index.css` → `ui-enhancements.css` → `dashboard.css` → page CSS  
4. Scripts: `notif-inbox.js`, `ui-shell.js`, `auth.js`, `main.js`, `dash-particles.js` as needed  
5. Shell: particle canvas, vignette, `#site-header`, `.container` → sidebar + `.main.main-with-header`  
6. Tokens: only `--bg`, `--panel`, `--accent`, etc. from §1  
7. Primary actions: cyan gradient + `#041018` text  
8. Radius `12–16px`, borders `var(--border)`, hover cyan soft + slight lift  
9. Call `JarcadeDashParticles.init` and `document.body.classList.add('is-ready')`  
10. Respect `prefers-reduced-motion` and logged-in header visibility patterns  

---

*Document generated from the jarcade frontend sources listed above. When the codebase changes, update this file to match — do not treat invented tokens as authoritative.*
