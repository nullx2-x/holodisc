/**
 * Platform burn-command generation.
 *
 * Wraps core/optical/isoWriter's buildBurnCommands with an explicit
 * platform:
 * - linux: xorriso / cdrskin lines from the core (unchanged), drive
 *   listing via `xorriso -devices`.
 * - darwin: same core lines for reference, drive listing via
 *   `drutil list`; real burning is the native apps/macos studio (IOKit).
 * - win32: NO command-line burner is generated here. Upstream ships a
 *   native Windows studio (apps/windows, Tauri + Rust Win32 SPTI) which
 *   supersedes the old port's ImgBurn command lines — use it to burn.
 *   This layer only surfaces the drive-listing command and the SPTI
 *   device path for information.
 *
 * Nothing here executes a burn. These are command strings for the user
 * (or a studio's Burn panel) to review and run.
 */
import { buildBurnCommands, type BurnCommands } from "../optical/isoWriter";
import { currentPlatform, sptiDevicePath, type PlatformId } from "./platform";

export interface PlatformBurnCommands extends BurnCommands {
  platform: PlatformId;
  /** Command that lists optical drives on this platform. */
  listDrivesCommand: string;
  /** SPTI raw device path (Windows) or sg node (Linux), when applicable. */
  rawDevicePath?: string;
  /** Human note about how burning works on this platform. */
  note?: string;
}

export function buildPlatformBurnCommands(
  isoFilename: string,
  drivePath: string,
  platform: PlatformId = currentPlatform(),
): PlatformBurnCommands {
  const base = buildBurnCommands(isoFilename, drivePath);
  if (platform === "win32") {
    const letter = drivePath.replace(/\\$/, "");
    return {
      ...base,
      platform,
      listDrivesCommand: `powershell -NoProfile -Command "Get-CimInstance Win32_CDROMDrive | Select-Object Drive,Name,MediaType"`,
      rawDevicePath: sptiDevicePath(letter),
      note: "On Windows, burn with HoloDisc Studio for Windows (apps/windows, native SPTI) — no CLI burner is generated here.",
    };
  }
  if (platform === "darwin") {
    return { ...base, platform, listDrivesCommand: "drutil list" };
  }
  return { ...base, platform, listDrivesCommand: "xorriso -devices" };
}
