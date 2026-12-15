# janim

License: Mozilla Public License, v. 2.0 (MPL-2.0)

**janim** is a browser-based SVG keyframe animator built with Vite and vanilla JavaScript. Edit inline SVG markup, bind variables and arithmetic expressions to keyframe tracks, preview at up to 60+ FPS, and export frames or H.264 MP4 videos directly in the browser.

[Live Demo:](https://thinknucleus.com/janim)

## Features

- **Keyframe table**: Animate numeric values and hex colors across frame ranges with `Linear`, `Ease In-Out`, and `Ping-Pong` easing, plus one-click segment chaining (`+ Chain`).
- **Template variables and expressions**: Reference keyframes with `{{var}}`, read the current frame with `{{frame}}`, and write inline arithmetic such as `{{1024 - ang}}`.
- **Live SVG editor and timeline**: Edit SVG XML alongside a live preview stage with play/pause, stop, and frame scrubbing.
- **Lightweight project and SVG saves**: Store image files (such as `.avif` or `.png`) in `public/` or keep clean source paths when saving `project.json` and `frame.svg`, avoiding Base64 bloat.
- **Direct browser export**:
  - **MP4 (H.264 / AVC)** encoded client-side via WebCodecs and `mediabunny`.
  - **AVIF** still frames with automatic fallback to **WebP** when native AVIF canvas encoding is unavailable.
  - **PNG** still frames and evaluated **SVG** snapshots.
  - Native **Save As** file picker (`showSaveFilePicker`) in Chromium browsers with standard download fallback elsewhere.
- **Preferences**: Configure frame rate (FPS), output scale (`%` of SVG `viewBox`), and video bitrate (Mbps), saved in `localStorage`.

## Project Structure

```text
.
├── index.html
├── package.json
├── vite.config.js
├── public/           # Static image assets referenced by href (e.g. galvano.avif)
└── src/
    ├── animator.js   # Easing, interpolation, expression evaluation, viewBox parsing
    ├── main.js       # UI state, timeline loop, asset resolution, and exporters
    └── style.css     # Split-pane layout and dark editor theme
```

## Getting Started

### Prerequisites

- Node.js (v18 or newer recommended) and `npm`
- A modern browser with WebCodecs support for MP4 export (Chrome, Edge, Brave, or Firefox)

### Install and Run

```bash
git clone github.com/jogijas/janim.git
cd janim
npm install
npm run dev
```

Open the local address printed by Vite (by default port `5173` on `localhost`).

### Production Build

```bash
npm run build
npm run preview
```

Serve the built files over `http` or `https` rather than opening `dist/index.html` directly from disk, since ES modules and asset fetches require an HTTP origin.

## Usage

1. Place background or sprite images (for example `galvano.avif`) inside `public/` and reference them in the SVG editor with `href="galvano.avif"`, or use **Insert Image...** in the toolbar.
2. Add or edit rows in the keyframe table (`Var`, `Start`, `End`, `Start F`, `End F`, `Easing`).
3. Bind variables inside SVG attributes or text nodes:

```xml
<svg version="1.1" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="ellipseClip">
      <ellipse cx="960" cy="540" rx="600" ry="380" />
    </clipPath>
  </defs>
  <g clip-path="url(#ellipseClip)">
    <image x="190" y="40" width="1536" height="1024" href="galvano.avif" />
    <polygon transform="rotate({{ang}} 960 620) translate(960 530)" points="0 -280 20 100 -20 100" fill="#e00" />
    <circle cx="960" cy="620" r="24" fill="#333" />
  </g>
</svg>
```

4. Use **Preferences...** to set FPS, resolution scale, and bitrate.
5. Export with **Save Project**, **Save .svg**, **Save .png**, **Save .avif** (falls back to `.webp`), or **Export .mp4**.

## Author

**J.S.Jasrotia** (`jogijas`)

## License

Copyright (c) 2026 J.S.Jasrotia.

This project is licensed under the **Mozilla Public License, v. 2.0** (`MPL-2.0`). See the `LICENSE` file in the repository root.

```text
This Source Code Form is subject to the terms of the Mozilla Public
License, v. 2.0. If a copy of the MPL was not distributed with this
file, You can obtain one at https://mozilla.org/MPL/2.0/.
```
