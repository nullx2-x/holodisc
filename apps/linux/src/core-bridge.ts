/**
 * Node-side bridge shared by the Electron main process and the fallback
 * web server (server.ts). It is the only place that touches the filesystem
 * or the encoder core; the renderer never imports node:fs.
 */
import { createHash } from "node:crypto";
import { closeSync as closeFd, openSync, readFileSync, writeFileSync, writeSync } from "node:fs";
import { buildPlatformBurnCommands, detectBurnTools, listOpticalDrives, type OpticalDrive } from "../../../core/platform/index";
import { currentPlatform, type PlatformId } from "../../../core/platform/platform";
import { generateIsoClustersAsync, planIso, type IsoBuildOptions } from "../../../core/optical/isoWriter";
import { modelMesh, projectMultiviewField, type ModelId } from "../../../core/optical/multiview";
import type { HoloDiscProject } from "./project";

export interface EncodeRequest {
  project: HoloDiscProject;
  outPath: string;
}

export interface EncodeResult {
  outPath: string;
  bytes: number;
  ms: number;
  sha256: string;
  clusters: number;
  totalSectors: number;
  psnStart: number;
  psnEnd: number;
  burnCommands: ReturnType<typeof buildPlatformBurnCommands>;
}

export function platformInfo(): { platform: PlatformId; drives: OpticalDrive[]; tools: ReturnType<typeof detectBurnTools> } {
  const platform = currentPlatform();
  return { platform, drives: listOpticalDrives(platform), tools: detectBurnTools(platform) };
}

export async function encodeProjectIso(req: EncodeRequest): Promise<EncodeResult> {
  const p = req.project;
  const mesh = modelMesh(p.model as ModelId);
  const field = projectMultiviewField(mesh, {
    views: p.views,
    rMinMm: p.rMinMm,
    rMaxMm: p.rMaxMm,
    lightElevationDeg: p.lightElevationDeg,
    carrierPeriodUm: p.carrierPeriodUm,
    brilliance: p.brilliance,
  });
  const iso: IsoBuildOptions = {
    mode: "hologram",
    clusters: p.clusters,
    field,
    mediaPosition: p.mediaPosition,
    volumeId: p.volumeId,
    createdAt: new Date(),
  };
  const plan = planIso(iso);
  const t0 = performance.now();
  const fd = openSync(req.outPath, "w");
  let bytes = 0;
  const hash = createHash("sha256");
  try {
    for await (const chunk of generateIsoClustersAsync(iso)) {
      const buf = Buffer.from(chunk.bytes);
      hash.update(buf);
      let off = 0;
      while (off < buf.length) {
        off += writeSync(fd, buf, off, buf.length - off);
      }
      bytes += buf.length;
    }
  } finally {
    closeFd(fd);
  }
  const platform = currentPlatform();
  const drives = listOpticalDrives(platform);
  const drive = drives[0]?.path ?? (platform === "win32" ? "E:" : "/dev/sr0");
  return {
    outPath: req.outPath,
    bytes,
    ms: performance.now() - t0,
    sha256: hash.digest("hex"),
    clusters: p.clusters,
    totalSectors: plan.totalSectors,
    psnStart: plan.psnStart,
    psnEnd: plan.psnEnd,
    burnCommands: buildPlatformBurnCommands(req.outPath, drive, platform),
  };
}

export function readTextFile(path: string): string {
  return readFileSync(path, "utf8");
}

export function writeTextFile(path: string, text: string): void {
  writeFileSync(path, text, "utf8");
}
