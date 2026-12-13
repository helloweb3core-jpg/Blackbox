# Blackbox

**An offline whiteboard and reference board for Windows — everything works without the internet.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Web-lightgrey)
![Electron](https://img.shields.io/badge/built%20with-Electron%2045-47848F)

> 🇧🇩 বাংলা ডকুমেন্টেশন: [README.bn.md](README.bn.md)

Blackbox is a desktop app for pinning images, video, documents and 3D models onto an infinite canvas, writing and sketching around them, and keeping each board private on your own disk. It was built for people who need a dependable workspace **without reliable internet** — designers collecting references, teachers preparing lessons, teams planning on a shared office network.

---

## Screenshots

A fresh board — drop in media, or start from a built-in template:

![The Blackbox canvas](docs/screenshots/canvas.webp)

Ready-made templates (Kanban, mind map, weekly plan, meeting notes, moodboard, storyboard):

<table>
  <tr>
    <td><img src="docs/screenshots/template-kanban.webp" alt="Kanban board template"></td>
    <td><img src="docs/screenshots/template-mindmap.webp" alt="Mind map template"></td>
  </tr>
</table>

Live collaboration — share a code or an invite link and edit together in real time:

![Sharing a board live](docs/screenshots/live-sharing.webp)

Everything on the board menu — export, print, password lock, version history and more:

![The board menu](docs/screenshots/board-menu.png)

---

## Features

- **Fully offline.** Core features need no server and no account. Your boards live in plain folders on your disk.
- **Any kind of reference.** Import images, GIFs, video, PSD (flattened), AI (when PDF-compatible), PDF, Word, PowerPoint, and 3D models (GLB, GLTF, FBX, OBJ).
- **Password-locked boards.** Lock a board and its text and media are encrypted on disk — unreadable even if someone opens the folder directly.
- **Live collaboration.** Share a board over your local network automatically, or over the internet via a free Cloudflare relay. Edits, cursors and names sync in real time, and everything is end-to-end encrypted by the share code.
- **Cross-platform reach.** A native Windows app, a Mac DMG build, and a browser version you can host yourself.
- **Version history.** Every board keeps its own `.history`.

## Install & run

### Windows (easiest)

Download the latest release, unzip, and run `Blackbox.exe`. Nothing to install.

### Build the Windows installer yourself

Install [Node.js (LTS)](https://nodejs.org), then from the source folder run `build.bat`. You'll get two files in the `release` folder:
- `Blackbox Setup <version>.exe` — an installer that asks where to install.
- `Blackbox-portable-<version>.exe` — runs without installing.

To test code changes directly, run `run.bat`.

### macOS (DMG)

A DMG can only be built on a Mac. Install Node.js, then Control-click `build-mac.command` and choose **Open**. After a few minutes you'll find `Blackbox-<version>-mac.dmg` in the `release` folder. It's a Universal build (Apple Silicon + Intel).

> The app is ad-hoc signed, not signed with a paid Apple Developer certificate, so the first launch is blocked by macOS. Open **System Settings → Privacy & Security** and click **Open Anyway** once.

## Where your data lives

The first time you run Blackbox it asks which folder to keep boards in (usually `Documents\Blackbox`). Each board is its own folder named `Board name [id]`, so you can see each one's size in your file explorer. Inside are `board.json`, a `media` folder for image/video files, and `.history` for version history.

Uninstalling the app or resetting your PC does **not** delete this folder. To restore your boards, reinstall and point the first screen ("Choose a folder") at the same folder. You can change the location later in **Preferences → Data folder**. Boards from the older Offline Board app can also be imported from the first screen.

## Password lock

From the board menu, set a password to encrypt that board's text and all its media files on disk. **If you forget the password there is no way to recover the board** — write it down somewhere safe.

## Keyboard shortcuts

| Action | Key |
|---|---|
| Screenshot straight onto the board | `Alt+Shift+S` (configurable in Preferences) |
| Add a file | `I` |
| Frame | `F` |
| Copy selection as image | `Ctrl+Shift+C` |
| Copy / paste formatting | `Ctrl+Alt+C` / `Ctrl+Alt+V` |
| Export PNG | `Ctrl+E` |
| Print | `Ctrl+P` |
| Show all shortcuts | `Shift+/` (`?`) |

Drag from the ruler to pull out a guide; drag it back onto the ruler to remove it.

## Live boards (working together)

Open the three-dot menu and choose **Share live** to get a code like `ZKFW-TJDP-7ZRR-5TST`. Send it to a colleague; they choose **Join a live board** and enter the code to open the board on their side. You can then edit together and see each other's cursors and names.

On the same office WiFi or network there's nothing to configure — the app discovers peers itself. (Allow the Windows Firewall prompt the first time.) All board text and files are encrypted with the code; the relay server cannot read anything. **Stop sharing** retires the code; anyone who joined keeps their own copy.

For people joining over the internet you'll need to host the small relay server — see below.

### Hosting the internet relay (Cloudflare, free)

The server code is in the `server` folder and runs on Cloudflare Workers' free plan (it uses Durable Objects with `new_sqlite_classes`, so no paid features are required). Create a free Cloudflare account, then either run `deploy-server.bat` (Windows, Node.js installed), or deploy manually:

```bash
cd server
npm install
npx wrangler login      # approve in the browser
npx wrangler deploy
```

Before deploying, run `npm install` and `npm run web` in the root folder so the latest web build lands in `server/public`. After deploy, copy the `workers.dev` address into **Preferences → "Internet server for live boards"** in Blackbox — everyone joining over the internet sets the same address.

The free plan allows 100,000 requests/day; past that the server pauses for the day with no bill — plenty for a small team. You can also run the relay locally with `node relay-server.js 8787`.

## Blackbox in the browser (for Mac and beyond)

Once the relay is hosted, the same address also serves the web version of Blackbox — open it in Safari or Chrome and the app runs with nothing to install. In Safari, **File → Add to Dock** makes it behave like a standalone app. **Share live** also offers a **Copy invite link** button that embeds both the server address and the code, so a Mac user clicking the link drops straight into the board.

Web boards are stored in that browser; clearing browser data clears the boards, so use **Save board file** from the menu for anything important. Direct LAN sharing, password lock, Word/PowerPoint import and the screenshot hotkey are Windows-app only.

## About the source

Built on Electron 45 with no server for core features. The main files are `main.js`, `preload.js` and the `renderer` folder. `scripts/build-vendor.js` builds pdf.js, three.js, ag-psd and other vendored libraries into `renderer/vendor`.

## Contributing

Issues and pull requests are welcome. For larger changes, please open an issue first to discuss what you'd like to change.

## License

Blackbox is released under the [MIT License](LICENSE). © Hasan Jubair.
