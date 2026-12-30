<div align="center">
<a href="https://jarcade.vercel.app/"><img src="images/social-preview.jpg" alt="Jarcade project preview" width="900"></a>

# Jarcade

**Classic Java mobile gaming, reimagined for the browser.**

[![Explore Jarcade](https://img.shields.io/badge/Live%20application-38BDF8?style=for-the-badge&logo=vercel&logoColor=black)](https://jarcade.vercel.app)

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)

<img src="images/banner.jpg" alt="Jarcade — Play Java games directly in your browser" width="100%">

</div>

## At a glance

| Explore | What it does |
| --- | --- |
| **Discover** | Browse the catalog of classic Java mobile games. |
| **Play** | Launch supported titles in the browser without installing an emulator. |
| **Contribute** | Use the upload and moderation workflows to manage games. |

## Overview

Jarcade is a browser-based arcade for discovering and playing compatible Java ME (J2ME) mobile games. It aims to preserve the experience of classic mobile gaming while providing a modern catalog, account interface and responsive player for desktop and mobile users.

This repository contains the web frontend. Authentication, storage and administrative operations depend on the separate [Jarcade backend](https://github.com/Michealshodipo56/jarcade-backend).

## Capabilities

| Area | Purpose |
| --- | --- |
| Game catalog | Browse games with cover art, categories and device compatibility information. |
| Browser player | Launch compatible JAR applications through the bundled runtime. |
| Responsive controls | Adapt the player to game dimensions, orientation and device input. |
| Accounts and favorites | Manage personal profiles and saved games through the API. |
| Community uploads | Submit game packages through the upload interface. |
| Administration | Manage game submissions and catalog operations through dedicated screens. |

> **Project status:** active development. Game compatibility varies. Uploads, moderation, authentication migration and responsive playback remain areas of ongoing verification; not all features are production-complete.

## How playback works

```mermaid
flowchart LR
  A[Browse catalog] --> B[Select compatible game]
  B --> C[Load game metadata and JAR]
  C --> D[Browser Java ME runtime]
  D --> E[Canvas and input controls]
  B --> F[Backend and storage]
```

Java ME applications are packaged as JAR archives containing Java bytecode and MIDlet metadata. Jarcade uses its browser runtime to execute supported applications and presents the game through a device-appropriate interface.

Compatibility depends on the runtime, application requirements, input mode and display profile. See the [developer notes](docs/developer_note.md) and [published catalog](games/PUBLISHED.md) for project-specific compatibility information.

## Repository structure

```text
src/
  pages/              HTML application pages
  styles/             Shared and page stylesheets
  scripts/
    pages/            Page-specific JavaScript
    core/             Authentication, storage and uploads
    games/            Game catalog, validation and player logic
    ui/               UI shell, animations and notifications
    generated/        Bundled Neon Auth client
  config/             API configuration
  pwa/                Manifest, service worker and registration
admin/                Administration interface
games/                Catalog data and game tooling
java/                 Java ME runtime (existing relative paths preserved)
images/               Branding and artwork
thumbnails/           Game artwork
scripts/              Build tooling and auth bundle entry
tests/browser/        Browser test and diagnostic pages
docs/                 Design system, developer notes and roadmap
public/               Generated deployment output (gitignored)
```

The build stages the organized frontend source into its existing public URL layout, so existing navigation, stylesheet references, service worker URLs and player paths do not need to change. The browser test pages retain their existing staged URLs for compatibility; they are not production features. Run the build before serving the site; do not serve the repository root.

## Getting started

Install a supported Node.js release and npm.

```bash
git clone https://github.com/Michealshodipo56/jarcade.git
cd jarcade
npm ci
npm run build
npx serve public
```

Open the local address printed by the static server. The build bundles the Neon Auth client, checks selected authentication scripts and stages frontend assets in `public/`.

For account, storage and administrative operations, configure a reachable backend using [config.js](src/config/config.js). The backend has its own setup requirements. The repository's [development checklist](docs/todo.md) describes the ongoing migration and verification work; consult it before changing authentication settings.

## Deployment

The frontend is designed for static hosting such as Vercel:

- Install dependencies with `npm ci`.
- Build with `npm run build`.
- Serve the generated `public/` directory.
- Configure an HTTPS API endpoint and matching backend CORS settings.
- Keep storage credentials and authentication secrets on the backend.

Do not expose unreviewed test pages or runtime credentials in a public deployment. Test the generated artifact before publishing.

## Verification

Run `npm run build` after frontend changes. Manual verification should cover desktop and mobile navigation, catalog loading, game launch, input controls, rotation, account flows and upload moderation. A successful build alone does not establish game compatibility.

## Game rights and safe execution

Only upload or distribute games that you own or are authorized to redistribute. The inclusion of artwork, game names or metadata does not imply ownership of third-party intellectual property. Treat uploaded JARs as untrusted input and validate them before execution or publication.

## Documentation

| Document | Purpose |
| --- | --- |
| [Design system](docs/design-system.md) | Visual tokens and layout conventions |
| [Developer notes](docs/developer_note.md) | Runtime and game compatibility notes |
| [Published games](games/PUBLISHED.md) | Catalog and device information |
| [Roadmap](docs/todo.md) | Outstanding implementation and verification tasks |
| [Backend repository](https://github.com/Michealshodipo56/jarcade-backend) | Server-side API |

## Contributing

Submit focused issues and pull requests. Include device/browser details for playback bugs, avoid adding unauthorized games or sensitive data, and verify the static build before requesting review.

---

<div align="center">

Built by [Micheal Shodipo](https://michealshodipo.dev/) ([@Michealshodipo56](https://github.com/Michealshodipo56)).

</div>
