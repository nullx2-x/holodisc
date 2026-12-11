# HoloDisc on Linux

Linux support added on the `linux-port-v2` branch, rebased onto the
restructured upstream layout (`core/`, `cli/`, `apps/`). It ports the
genuine gaps of the earlier `windows-linux-port` branch (based on the
pre-restructure tree) and drops everything upstream now ships itself.

## What was added

- **`core/platform/`** — OS platform layer shared by the CLI and studios:
  - Linux optical-drive enumeration from `/sys/block/sr*` with the
    matching `/dev/sg*` generic-SCSI node (`listLinuxDrives`), plus
    macOS `drutil list` and Windows WMI enumeration for the CLI.
    Enumeration never throws; no drives → empty list → dry-run mode.
  - Linux burn-tool detection on PATH: xorriso, cdrskin, wodim, cdrecord.
  - Platform burn commands wrapping `core/optical`'s
    `buildBurnCommands`: Linux xorriso/cdrskin lines, per-platform
    drive-listing commands, platform default `--drive`
    (Linux `/dev/sr0`, macOS `/dev/disk2`, Windows: first enumerated).
- **`cli/`** — new `holodisc drives` subcommand (drives + burn tools +
  default drive), platform-aware `--drive` default for
  `calibrate`/`encode`, and Windows Explorer artefacts (`Thumbs.db`,
  `desktop.ini`) are skipped when collecting `--media` folders, like
  `.DS_Store` already was.
- **`apps/linux/`** — Electron Studio for Linux: Canvas2D disc preview
  from the real `core/optical` multiview field, reference-image relief
  preview, `.holodisc.json` project save/load (tolerant macOS
  `project.json` import), ISO export through the encoder core, and a
  Burn panel (drive list, tool detection, dry-run by default — it never
  executes a burn). A no-Electron web mode (`npm run start:web`) serves
  the same UI. Packaging: electron-builder AppImage + deb.
- **`.github/workflows/linux.yml`** — ubuntu job: core/CLI
  typecheck + tests, then the Linux Studio typecheck + build. The
  existing `ci.yml` jobs (ubuntu core-and-cli, macos-swift,
  windows-check) are untouched.

## Dropped from the old port (upstream now covers it)

- **Windows burning** — upstream's native `apps/windows/` (Tauri v2 +
  Rust Win32 SCSI SPTI burner, MSI/NSIS release workflow) supersedes
  the old port's ImgBurn command generation. The platform layer now
  points Windows users at `apps/windows` and generates no Windows
  burner command.
- **Windows GUI** — the old Electron app's Windows target is dropped;
  `apps/linux` is Linux-only (AppImage/deb).
- **DepthProvider / ONNX stub** — not ported. Upstream's TypeScript
  core has no depth-estimation provider; image→relief depth stays a
  future step (Core ML → ONNX Runtime) as noted in the studio UI.
- **C fast loops** — not used by the TypeScript encoder; if the macOS
  `trellis_17pp.c` is ever built on Windows its `<pthread.h>` use
  (`pthread_once` / `pthread_rwlock_t`) will need a Windows port.

## Verified on Linux (this branch)

- Root: `npm test` — 98 tests pass (87 upstream + 11 new
  `core/platform` tests); `npm run typecheck` clean.
- CLI: `holodisc drives` runs (no drives / no burn tools on the test
  VM → graceful dry-run output).
- `apps/linux`: `npm run build` and `npm run typecheck` clean; web
  mode `/api/health`, `/api/platform` and `/api/encode` verified
  (4 MiB ISO produced); Electron launches under Xvfb.

## Limitations

- Real BD-R/DVD-R burning is **not verified** on Linux hardware:
  no optical drive was attached to the test machine. The burn panel
  and CLI only print the xorriso/cdrskin commands for manual review.
- The Linux Studio has no native MMC transport (no `/dev/sg*` SG_IO
  writer); burning is via the printed xorriso/cdrskin commands.
- GUI parity with the macOS studio is partial: no Gaussian splat /
  USDZ / STL import, no Zoetrope, no AI designer (same gaps as the
  old desktop port; CLI `--obj` covers OBJ meshes).
