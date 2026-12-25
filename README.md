# Voxel View

Live site: [https://peterkuo.github.io/voxel-view/](https://peterkuo.github.io/voxel-view/)

Public directory: [TaiOne Web Apps](https://peterkuo.github.io/webApps/)

An offline 5×5×5 isometric wooden-block spatial builder for phones, tablets, and desktops. Tap to place or remove beechwood cubes, drag or press the turn buttons to rotate around the tray, and watch the live **Top**, **Front**, and **Right** orthographic projections update immediately.

## Features

- **12 progressive puzzles**: Start from a single block and work up to arches, bridges, hollow courtyard frames, a 3D cross, and a spiral tower. When all three projections match, soft golden seam lines light up with a gentle wooden chime.
- **Free build & URL hash puzzle sharing**: Build your own 5×5×5 sculpture and tap **Share** to generate a compact `#p=...` link (125-bit voxel encoding, 22 characters). The puzzle travels solely inside the URL fragment — nothing is uploaded.
- **Drafting-aligned orthographic views**: Desktop displays Top directly above Front and Right beside Front, matching standard third-angle projection layout. Mobile portrait places all three views side-by-side right beneath the wooden tray so everything fits on one screen.
- **Tactile & calm**: Deterministic subtle wood-grain shading, smooth 90° rotation animation (respects `prefers-reduced-motion`), 60-step Undo (including restoring after Clear), optional hint ghost block, and gesture-only WebAudio wooden taps (zero silent keep-alive audio).
- **18 languages**: Complete interface in English, 繁體中文, 简体中文, 日本語, 한국어, Español, Português, Français, Deutsch, Italiano, Русский, Türkçe, العربية (RTL), हिन्दी, বাংলা, Bahasa Indonesia, Tiếng Việt, and ไทย. Automatic mode uses the browser’s primary language or falls back to English.

## Page views and privacy

On the official GitHub Pages site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page views under the fixed path `/voxel-view/` with a fixed title and random cache buster. URL parameters, `#p=...` puzzle fragments, user actions, and saved preferences are never sent. Local previews, offline launches, and downloaded HTML files skip counting.

Only language preference, sound/guide toggles, last level, and solved level IDs are stored locally on your device. No account, no ads, and zero runtime external CDNs.

## Updates and offline use

- **Browser tabs** check for a newer release each time you open or reload the page.
- **Installed home-screen apps** keep a separate copy and update only when you tap **? → Check for updates and install**. Reloads pause if you have an unfinished build in progress.
- **Standalone offline HTML**: Press `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save `voxel-view.html`. The standalone file never auto-updates, even when online.

### Add to Home Screen

- **iPhone / iPad (Safari)**: Tap **Share → Add to Home Screen → Add**.
- **Android (Chrome)**: Open the **⋮** menu and choose **Install** or **Add to Home screen**, then follow the prompts.

## Version history

Open **?** and expand **Version history** while online to open or download older fixed releases in separate tabs with isolated preferences.

## Development

Requires Node.js 22.15+ (or 24+) and Git. Run from the repository root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). In the sibling `webapp-kit` workspace you can also run:

```sh
node tools/stability-lint.mjs voxel-view
node tools/stability-smoke.mjs voxel-view
```

## Limitations

- Single-player spatial learning tool; no cloud sync across devices.
- Physical iOS/Android touch ergonomics and Safari home-screen standalone behavior should be verified on real devices in addition to headless browser simulation.
- Current release is marked **v001 · Beta** pending real-user polishing and Persona QA before removing the Beta badge.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
