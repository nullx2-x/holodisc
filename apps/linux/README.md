# HoloDisc Studio — Linux

Linux desktop studio for HoloDisc (Electron), reusing the TypeScript
BD-R / DVD-R encoder core in `../../core/optical/` and the Linux platform
layer in `../../core/platform/` directly (no Swift, no Metal, no Core ML).
Windows has its own native studio (`../windows/`, Tauri + SPTI) and macOS
its own (`../macos/`); this app is the Linux counterpart.

## Run

```bash
cd apps/linux
npm install
npm run build        # tsc (main/server) + esbuild bundle (renderer)
npm start            # Electron app
# — or without Electron —
npm run start:web    # http://127.0.0.1:18770/ (same UI, /api/* backend)
```

## What it does

- **Disc preview** — Canvas2D, real multiview field from
  `core/optical/multiview` + CIE 1931 hue sweep from `core/optical/optics`.
  Model / views / brilliance / light-elevation / tilt controls re-render live.
- **Reference image** — load an image for a 2D relief preview mapped onto
  the disc annulus. ISO encode still uses the selected 3D model.
- **Project save/load** — `.holodisc.json` (subset of the macOS
  `.holodisc/project.json`, schemaVersion 1). macOS `project.json` files
  can be imported tolerantly (title/views/light/renderStyle/mediaPosition).
- **Export ISO** — runs the real encoder core in the Node backend
  (Electron IPC / `/api/encode`), reports size, PSN range and SHA-256.
- **Burn panel** — lists detected drives via `core/platform` (Linux
  `/sys/block/sr*` + `/dev/sg*`, macOS `drutil`, Windows WMI), shows the
  detected Linux burn tools (xorriso / cdrskin / wodim / cdrecord) and
  prints the platform burn command for review. Dry-run by default; this
  build does **not** execute a burn. On Windows, burning belongs to the
  native `../windows/` studio (SPTI).

## Packaging

```bash
npm run dist:linux  # AppImage + .deb
```

See `../../docs/LINUX.md` for the Linux port notes, parity and limitations.
