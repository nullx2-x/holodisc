/**
 * Optical-drive enumeration, per platform. Never throws: on any failure
 * (no drives, missing tools, not the right OS) it returns an empty list and
 * the caller falls back to the platform default drive path / dry-run mode.
 *
 * Linux:  /sys/block/sr* (+ /dev/srN, /dev/sgN) — no external tool needed.
 * Windows: PowerShell `Get-CimInstance Win32_CDROMDrive` (built in).
 * macOS:  `drutil list` (built in); the native studio uses IOKit instead.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { currentPlatform, sptiDevicePath, type PlatformId } from "./platform";

export interface OpticalDrive {
  /** Path to pass to the burner: /dev/sr0, E:, or /dev/diskN. */
  path: string;
  /** SPTI / sg device path for raw MMC transport, when known. */
  rawPath?: string;
  /** Drive model string as reported by the OS, when known. */
  model?: string;
  /** True when the drive reports BD-R / Blu-ray capability (best effort). */
  blurayCapable?: boolean;
  platform: PlatformId;
}

function readText(path: string): string | null {
  try {
    return readFileSync(path, "utf8").trim();
  } catch {
    return null;
  }
}

export function listLinuxDrives(): OpticalDrive[] {
  const out: OpticalDrive[] = [];
  let blocks: string[] = [];
  try {
    blocks = readdirSync("/sys/block").filter((n) => n.startsWith("sr"));
  } catch {
    return out;
  }
  for (const name of blocks.sort()) {
    const dev = `/dev/${name}`;
    if (!existsSync(dev)) continue;
    const model = readText(`/sys/block/${name}/device/model`) ?? readText(`/sys/block/${name}/device/vendor`)
      ? [readText(`/sys/block/${name}/device/vendor`), readText(`/sys/block/${name}/device/model`)].filter(Boolean).join(" ")
      : undefined;
    // The matching sg node: /sys/block/srN/device/generic -> ../../sgN
    let rawPath: string | undefined;
    try {
      const generic = readFileSync(`/sys/block/${name}/device/generic`, "utf8");
      const m = /sg\d+/.exec(generic);
      if (m) rawPath = `/dev/${m[0]}`;
    } catch {
      rawPath = undefined;
    }
    out.push({ path: dev, rawPath, model: model || undefined, platform: "linux" });
  }
  return out;
}

interface Win32CdromDrive {
  Drive?: string;
  Name?: string;
  MediaType?: string;
  Caption?: string;
}

export function listWindowsDrives(): OpticalDrive[] {
  try {
    const raw = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Get-CimInstance Win32_CDROMDrive | Select-Object Drive,Name,MediaType,Caption | ConvertTo-Json -Compress",
      ],
      { encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    if (!raw) return [];
    const parsed: Win32CdromDrive | Win32CdromDrive[] = JSON.parse(raw);
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    return rows
      .filter((r) => typeof r.Drive === "string" && r.Drive.length > 0)
      .map((r) => {
        const letter = (r.Drive as string).replace(/\\$/, "");
        const model = r.Name ?? r.Caption ?? undefined;
        const media = (r.MediaType ?? "").toLowerCase();
        return {
          path: letter,
          rawPath: sptiDevicePath(letter),
          model,
          blurayCapable: media.includes("blu") || media.includes("bd-") || undefined,
          platform: "win32" as const,
        };
      });
  } catch {
    return [];
  }
}

export function listMacOsDrives(): OpticalDrive[] {
  try {
    const raw = execFileSync("drutil", ["list"], { encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"] });
    const out: OpticalDrive[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const m = /^\s*\d+\s+(\/dev\/disk\d+)\s+(.+)$/.exec(line);
      if (m) out.push({ path: m[1], model: m[2].trim() || undefined, platform: "darwin" });
    }
    return out;
  } catch {
    return [];
  }
}

export function listOpticalDrives(platform: PlatformId = currentPlatform()): OpticalDrive[] {
  switch (platform) {
    case "linux":
      return listLinuxDrives();
    case "win32":
      return listWindowsDrives();
    case "darwin":
      return listMacOsDrives();
  }
}

/** Is `tool` on PATH (or an existing file path)? Used to detect xorriso / cdrskin without spawning a shell. */
export function toolAvailable(tool: string): boolean {
  if (tool.includes("/") || tool.includes("\\")) return existsSync(tool);
  const pathEnv = process.env.PATH ?? "";
  const sep = process.platform === "win32" ? ";" : ":";
  const exts = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of pathEnv.split(sep)) {
    if (!dir) continue;
    for (const ext of exts) {
      try {
        if (existsSync(`${dir}/${tool}${ext}`)) return true;
      } catch {
        /* ignore */
      }
    }
  }
  return false;
}

export interface BurnTools {
  xorriso: boolean;
  cdrskin: boolean;
  wodim: boolean;
  cdrecord: boolean;
}

/** Detect the Linux burn toolchain on PATH. Windows burning is handled by
 * the native apps/windows studio (SPTI), macOS by apps/macos (IOKit), so
 * no Windows/macOS burn tools are probed here. */
export function detectBurnTools(_platform: PlatformId = currentPlatform()): BurnTools {
  return {
    xorriso: toolAvailable("xorriso"),
    cdrskin: toolAvailable("cdrskin"),
    wodim: toolAvailable("wodim"),
    cdrecord: toolAvailable("cdrecord"),
  };
}
