import { describe, expect, it } from "vitest";
import { buildBurnCommands, shellQuote } from "../optical/isoWriter";
import { buildPlatformBurnCommands, detectBurnTools, listLinuxDrives, listOpticalDrives } from "./index";
import { currentPlatform, defaultDrivePath, normaliseDriveArg, shellQuoteForPlatform, sptiDevicePath } from "./platform";

describe("platform detection", () => {
  it("maps Node platforms", () => {
    expect(currentPlatform("win32")).toBe("win32");
    expect(currentPlatform("darwin")).toBe("darwin");
    expect(currentPlatform("linux")).toBe("linux");
    expect(currentPlatform("freebsd")).toBe("linux");
  });

  it("gives a Linux default drive and no fixed Windows default", () => {
    expect(defaultDrivePath("linux")).toBe("/dev/sr0");
    expect(defaultDrivePath("darwin")).toBe("/dev/disk2");
    expect(defaultDrivePath("win32")).toBeNull();
  });

  it("converts Windows drive letters to SPTI paths", () => {
    expect(sptiDevicePath("E:")).toBe("\\\\.\\E:");
    expect(sptiDevicePath("e")).toBe("\\\\.\\E:");
    expect(sptiDevicePath("\\\\.\\E:")).toBe("\\\\.\\E:");
    expect(sptiDevicePath("/dev/sr0")).toBe("/dev/sr0");
    expect(normaliseDriveArg("e", "win32")).toBe("E:");
    expect(normaliseDriveArg("/dev/sr0", "linux")).toBe("/dev/sr0");
  });
});

describe("shell quoting", () => {
  it("keeps POSIX quoting as the default (existing behaviour)", () => {
    expect(shellQuote("my disc.iso")).toBe("'my disc.iso'");
    expect(shellQuote("holodisc.iso")).toBe("holodisc.iso");
  });

  it("quotes Windows paths with double quotes", () => {
    expect(shellQuoteForPlatform("my disc.iso", "win32")).toBe('"my disc.iso"');
    expect(shellQuoteForPlatform("holodisc.iso", "win32")).toBe("holodisc.iso");
  });
});

describe("burn commands", () => {
  it("keeps the exact Linux xorriso/cdrskin lines by default", () => {
    const burn = buildBurnCommands("holodisc.iso", "/dev/sr0");
    expect(burn.xorriso).toBe("xorriso -as cdrecord -v dev=/dev/sr0 -dao holodisc.iso");
    expect(burn.cdrskin).toBe("cdrskin -v dev=/dev/sr0 stream_recording=on -dao holodisc.iso");
    expect(burn.findDrive).toBe("xorriso -devices");
  });

  it("generates platform burn commands for Linux", () => {
    const burn = buildPlatformBurnCommands("holodisc.iso", "/dev/sr0", "linux");
    expect(burn.platform).toBe("linux");
    expect(burn.xorriso).toContain("dev=/dev/sr0");
    expect(burn.listDrivesCommand).toBe("xorriso -devices");
  });

  it("points Windows at the native apps/windows studio (no ImgBurn)", () => {
    const burn = buildPlatformBurnCommands("my disc.iso", "E:", "win32");
    expect(burn.platform).toBe("win32");
    expect(burn.rawDevicePath).toBe("\\\\.\\E:");
    expect(burn.listDrivesCommand).toContain("Win32_CDROMDrive");
    expect(burn.note).toContain("apps/windows");
  });

  it("emits drutil on macOS", () => {
    const burn = buildPlatformBurnCommands("holodisc.iso", "/dev/disk2", "darwin");
    expect(burn.listDrivesCommand).toBe("drutil list");
  });
});

describe("drive enumeration", () => {
  it("returns an array (empty on this drive-less VM) and never throws", () => {
    expect(() => listOpticalDrives("linux")).not.toThrow();
    expect(listLinuxDrives()).toEqual([]);
    expect(listOpticalDrives("linux")).toEqual([]);
    // Windows enumeration must not throw on Linux either (powershell absent).
    expect(listOpticalDrives("win32")).toEqual([]);
  });

  it("detects burn tools without throwing", () => {
    const tools = detectBurnTools("linux");
    expect(typeof tools.xorriso).toBe("boolean");
    expect(typeof tools.cdrskin).toBe("boolean");
  });
});
