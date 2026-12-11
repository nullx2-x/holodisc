/**
 * Cross-platform project format.
 *
 * A HoloDisc Studio (apps/linux/) project is a single JSON file, normally
 * saved with a `.holodisc.json` extension. It is a *subset* of the macOS
 * studio's `.holodisc` package (`project.json`, schemaVersion 1 — see
 * apps/macos/Sources/HoloDiscCore/ProjectStore.swift): the fields below map
 * 1:1 onto the macOS keys of the same name, so a desktop project can be
 * opened by the macOS studio's tolerant reader (unknown/missing keys take
 * defaults) and a macOS `project.json` can be imported here (importer is
 * tolerant: only schemaVersion/title/views/lightElevationDeg/layers are
 * read; mesh/bitmap assets referenced under assets/ are not imported yet).
 *
 * Render styles map to carrier periods in core-bridge.ts:
 * sculpted3D 1.19 µm (default), stereoParallax3D 0.90 µm, crispHologram 1.50 µm.
 */
export type ModelId = "star" | "crystal" | "torus";
export type RenderStyle = "sculpted3D" | "stereoParallax3D" | "crispHologram";
export type MediaPosition = "inner" | "outer";

export interface HoloDiscProject {
  schemaVersion: 1;
  app: "holodisc-desktop";
  title: string;
  model: ModelId;
  views: number;
  lightElevationDeg: number;
  lightAzimuthDeg: number;
  brilliance: number;
  carrierPeriodUm: number;
  renderStyle: RenderStyle;
  rMinMm: number;
  rMaxMm: number;
  clusters: number;
  mediaPosition: MediaPosition;
  volumeId?: string;
  /** Data URL of the reference image (2D relief preview only), if any. */
  imageDataUrl?: string;
  savedAt?: string;
}

export function defaultProject(title = "Untitled HoloDisc"): HoloDiscProject {
  return {
    schemaVersion: 1,
    app: "holodisc-desktop",
    title,
    model: "star",
    views: 16,
    lightElevationDeg: 35,
    lightAzimuthDeg: 0,
    brilliance: 1,
    carrierPeriodUm: 1.19,
    renderStyle: "sculpted3D",
    rMinMm: 24,
    rMaxMm: 58,
    clusters: 64,
    mediaPosition: "inner",
  };
}

export function validateProject(raw: unknown): HoloDiscProject {
  if (typeof raw !== "object" || raw === null) throw new Error("project is not a JSON object");
  const p = raw as Record<string, unknown>;
  if (p.schemaVersion !== 1) throw new Error(`unsupported project schemaVersion: ${String(p.schemaVersion)}`);
  const base = defaultProject(typeof p.title === "string" && p.title ? p.title : "Untitled HoloDisc");
  const num = (key: string, fallback: number) => (typeof p[key] === "number" && Number.isFinite(p[key]) ? (p[key] as number) : fallback);
  const model = p.model === "crystal" || p.model === "torus" ? p.model : "star";
  const renderStyle: RenderStyle =
    p.renderStyle === "stereoParallax3D" || p.renderStyle === "crispHologram" ? (p.renderStyle as RenderStyle) : "sculpted3D";
  return {
    ...base,
    title: base.title,
    model,
    views: Math.max(1, Math.min(64, Math.round(num("views", base.views)))),
    lightElevationDeg: num("lightElevationDeg", base.lightElevationDeg),
    lightAzimuthDeg: num("lightAzimuthDeg", base.lightAzimuthDeg),
    brilliance: Math.max(0, Math.min(1, num("brilliance", base.brilliance))),
    carrierPeriodUm: num("carrierPeriodUm", base.carrierPeriodUm),
    renderStyle,
    rMinMm: num("rMinMm", base.rMinMm),
    rMaxMm: num("rMaxMm", base.rMaxMm),
    clusters: Math.max(16, Math.round(num("clusters", base.clusters))),
    mediaPosition: p.mediaPosition === "outer" ? "outer" : "inner",
    volumeId: typeof p.volumeId === "string" ? p.volumeId : undefined,
    imageDataUrl: typeof p.imageDataUrl === "string" ? p.imageDataUrl : undefined,
    savedAt: typeof p.savedAt === "string" ? p.savedAt : undefined,
  };
}

export function serializeProject(p: HoloDiscProject): string {
  return JSON.stringify({ ...p, savedAt: new Date().toISOString() }, null, 2);
}

/** Tolerant import of a macOS .holodisc project.json (see header). */
export function importMacOsProjectJson(raw: unknown): HoloDiscProject {
  if (typeof raw !== "object" || raw === null) throw new Error("project.json is not a JSON object");
  const p = raw as Record<string, unknown>;
  const schemaVersion = typeof p.schemaVersion === "number" ? p.schemaVersion : 1;
  if (schemaVersion > 1) throw new Error(`unsupported macOS project schemaVersion: ${schemaVersion}`);
  const project = defaultProject(typeof p.title === "string" && p.title ? p.title : "Imported (macOS)");
  const num = (key: string, fallback: number) => (typeof p[key] === "number" && Number.isFinite(p[key]) ? (p[key] as number) : fallback);
  project.views = Math.max(1, Math.min(64, Math.round(num("views", project.views))));
  project.lightElevationDeg = num("lightElevationDeg", project.lightElevationDeg);
  project.lightAzimuthDeg = num("lightAzimuthDeg", project.lightAzimuthDeg);
  if (typeof p.renderStyle === "string") {
    if (p.renderStyle === "stereoParallax3D") { project.renderStyle = "stereoParallax3D"; project.carrierPeriodUm = 0.9; }
    else if (p.renderStyle === "crispHologram") { project.renderStyle = "crispHologram"; project.carrierPeriodUm = 1.5; }
  }
  if (p.mediaPosition === "outer") project.mediaPosition = "outer";
  return project;
}
