/**
 * Platform abstraction for HoloDisc on Linux / Windows / macOS.
 * (Ported from the windows-linux-port branch, adapted to the restructured
 * core/ layout. The Windows *burner* is upstream's native apps/windows
 * Tauri/SPTI studio; this layer only enumerates drives and, on Linux,
 * detects the xorriso/cdrskin toolchain.)
 *
 * The encoder core in core/optical is pure TypeScript and has no OS assumptions.
 * Everything OS-specific about *burning* — drive enumeration, the default
 * drive path, shell quoting and the burn command line — lives here (and in
 * drives.ts / burn.ts), so the CLI and the desktop studio can share it.
 *
 * Conventions:
 * - Linux drive paths are `/dev/srN` (block device) with the matching
 *   `/dev/sgN` generic-SCSI node for MMC transport when present.
 * - Windows drive paths are a drive letter (`E:`) for user display and the
 *   SPTI device path (`\\.\E:`) for raw SCSI pass-through
 *   (IOCTL_SCSI_PASS_THROUGH_DIRECT). See burn.ts.
 * - macOS keeps the existing behaviour: the native studio burns through
 *   IOKit SCSI; the CLI prints the Linux-style xorriso lines as before.
 */
export type PlatformId = "linux" | "win32" | "darwin";

export function currentPlatform(nodePlatform: NodeJS.Platform = process.platform): PlatformId {
  if (nodePlatform === "win32") return "win32";
  if (nodePlatform === "darwin") return "darwin";
  return "linux";
}

export function isWindows(platform: PlatformId = currentPlatform()): boolean {
  return platform === "win32";
}

/** Default `--drive` value for the platform. Windows has no fixed default — callers should prefer the first drive from listOpticalDrives(). */
export function defaultDrivePath(platform: PlatformId = currentPlatform()): string | null {
  switch (platform) {
    case "linux":
      return "/dev/sr0";
    case "darwin":
      return "/dev/disk2";
    case "win32":
      return null;
  }
}

/**
 * Quote one shell argument for the target platform.
 * POSIX: single quotes (unchanged from the original shellQuote).
 * Windows cmd.exe: double quotes, doubling inner `"` and escaping `%`.
 * PowerShell callers should pass values through --% or single quotes instead;
 * this helper targets cmd.exe / ImgBurn-style command lines.
 */
export function shellQuoteForPlatform(value: string, platform: PlatformId = currentPlatform()): string {
  if (platform === "win32") {
    if (/^[A-Za-z0-9_./:=@\\-]+$/.test(value)) return value;
    return `"${value.replace(/"/g, '""').replace(/%/g, "%%")}"`;
  }
  return /^[A-Za-z0-9_./:=@-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Convert a Windows drive letter (`E:` / `E`) to its SPTI device path (`\\.\E:`). Other inputs pass through unchanged. */
export function sptiDevicePath(drive: string): string {
  const m = /^([A-Za-z]):?$/.exec(drive.trim());
  if (m) return `\\\\.\\${m[1].toUpperCase()}:`;
  if (/^\\\\\.\\[A-Za-z]:$/.test(drive.trim())) return drive.trim();
  return drive;
}

/** Normalise a user-supplied drive argument: `E` -> `E:` on Windows, otherwise unchanged. */
export function normaliseDriveArg(drive: string, platform: PlatformId = currentPlatform()): string {
  if (platform === "win32") {
    const m = /^([A-Za-z])$/.exec(drive.trim());
    if (m) return `${m[1].toUpperCase()}:`;
  }
  return drive;
}
