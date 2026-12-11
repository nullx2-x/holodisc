/**
 * HoloDisc Studio renderer (Canvas2D preview + controls).
 *
 * Preview physics: the multiview field from core/optical is the real encoder
 * core (projectMultiviewField). Each disc pixel samples that field for
 * brightness; its hue comes from the +1 diffraction order — wavelength
 * 400–700 nm swept across each view sector, via optics.wavelengthToHex
 * (CIE 1931). Dark cells stay in the TIR dark field (near-black), exactly
 * as the macOS Metal shader models it. This is a simulation preview, not
 * a pixel-exact copy of the Metal shader.
 *
 * Backend: in Electron, window.holodisc (preload IPC); in web mode,
 * fetch() against the local server's /api/*. ISO encode always runs in
 * the Node backend, never in the renderer.
 */
import { modelMesh, projectMultiviewField, sampleField, type ModelId } from "../../../core/optical/multiview";
import { wavelengthToHex } from "../../../core/optical/optics";
import { defaultProject, validateProject, type HoloDiscProject, type RenderStyle } from "./project";

declare global {
  interface Window {
    holodisc?: {
      platform: () => Promise<unknown>;
      encode: (p: HoloDiscProject, out: string) => Promise<unknown>;
      saveDialog: (o: unknown) => Promise<string | null>;
      openDialog: (o: unknown) => Promise<string | null>;
      readProjectFile: (p: string) => Promise<HoloDiscProject>;
      writeProjectFile: (p: string, proj: HoloDiscProject) => Promise<boolean>;
    };
  }
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $("disc") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const logEl = $("log") as HTMLPreElement;
const statusEl = $("status");

let project: HoloDiscProject = defaultProject();
let imageCanvas: HTMLCanvasElement | null = null;

function log(msg: string): void {
  logEl.textContent = msg;
}
function status(msg: string): void {
  statusEl.textContent = msg;
}

function readProjectFromUi(): HoloDiscProject {
  const renderStyle = ($("renderStyle") as HTMLSelectElement).value as RenderStyle;
  const carrier = renderStyle === "stereoParallax3D" ? 0.9 : renderStyle === "crispHologram" ? 1.5 : 1.19;
  return validateProject({
    ...project,
    title: ($("title") as HTMLInputElement).value || "Untitled HoloDisc",
    model: ($("model") as HTMLSelectElement).value as ModelId,
    renderStyle,
    carrierPeriodUm: carrier,
    views: Number(($("views") as HTMLInputElement).value),
    brilliance: Number(($("brilliance") as HTMLInputElement).value),
    lightElevationDeg: Number(($("elevation") as HTMLInputElement).value),
    clusters: Number(($("clusters") as HTMLSelectElement).value),
  });
}

function applyProjectToUi(p: HoloDiscProject): void {
  project = p;
  ($("title") as HTMLInputElement).value = p.title;
  ($("model") as HTMLSelectElement).value = p.model;
  ($("renderStyle") as HTMLSelectElement).value = p.renderStyle;
  ($("views") as HTMLInputElement).value = String(p.views);
  ($("brilliance") as HTMLInputElement).value = String(p.brilliance);
  ($("elevation") as HTMLInputElement).value = String(p.lightElevationDeg);
  ($("clusters") as HTMLSelectElement).value = String(p.clusters);
  syncOutputs();
}

function syncOutputs(): void {
  ($("viewsOut") as HTMLOutputElement).value = ($("views") as HTMLInputElement).value;
  ($("brillianceOut") as HTMLOutputElement).value = Number(($("brilliance") as HTMLInputElement).value).toFixed(2);
  ($("elevationOut") as HTMLOutputElement).value = ($("elevation") as HTMLInputElement).value;
  ($("tiltOut") as HTMLOutputElement).value = ($("tilt") as HTMLInputElement).value;
}

function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function renderPreview(): void {
  const p = readProjectFromUi();
  project = p;
  const tiltDeg = Number(($("tilt") as HTMLInputElement).value);
  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  let field;
  if (imageCanvas) {
    field = null;
  } else {
    const mesh = modelMesh(p.model);
    field = projectMultiviewField(mesh, {
      views: p.views,
      rMinMm: p.rMinMm,
      rMaxMm: p.rMaxMm,
      lightElevationDeg: p.lightElevationDeg,
      carrierPeriodUm: p.carrierPeriodUm,
      brilliance: p.brilliance,
    });
  }
  const imgCtx = imageCanvas?.getContext("2d");
  const imgData = imgCtx && imageCanvas ? imgCtx.getImageData(0, 0, imageCanvas.width, imageCanvas.height).data : null;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / cx;
      const dy = (y - cy) / cy;
      const rr = Math.hypot(dx, dy);
      const k = (y * size + x) * 4;
      // Disc annulus: hub hole 7.5/60, data band 24–58/60, rim to 60/60.
      if (rr < 7.5 / 60 || rr > 1) {
        data[k + 3] = 255;
        continue;
      }
      if (rr < 24 / 60 || rr > 58 / 60) {
        // Clamp ring / outer rim: dark polycarbonate.
        data[k] = 18; data[k + 1] = 18; data[k + 2] = 22; data[k + 3] = 255;
        continue;
      }
      const radiusMm = rr * 60;
      let theta = Math.atan2(dy, dx) + (tiltDeg * Math.PI) / 180;
      if (theta < 0) theta += 2 * Math.PI;
      let brightness: number;
      if (imgData && imageCanvas) {
        // Map disc (r,θ) to image: θ -> x, r -> y (top = outer radius).
        const ix = Math.min(imageCanvas.width - 1, Math.floor((theta / (2 * Math.PI)) * imageCanvas.width));
        const iy = Math.min(imageCanvas.height - 1, Math.floor(((58 - radiusMm) / 34) * imageCanvas.height));
        const ik = (iy * imageCanvas.width + ix) * 4;
        brightness = ((imgData[ik] + imgData[ik + 1] + imgData[ik + 2]) / 3 / 255) * p.brilliance;
      } else if (field) {
        brightness = sampleField(field, radiusMm, theta);
      } else {
        brightness = 0;
      }
      // +1 order hue: sweep 400–700 nm across each view sector.
      const sector = (theta / (2 * Math.PI)) * p.views;
      const frac = sector - Math.floor(sector);
      const lambda = 400 + 300 * frac;
      const [r, g, b] = hexToRgb(wavelengthToHex(lambda));
      const bright = Math.min(1, brightness);
      data[k] = Math.round(r * bright);
      data[k + 1] = Math.round(g * bright);
      data[k + 2] = Math.round(b * bright);
      data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (field) {
    ($("fieldInfo") as HTMLElement).textContent =
      `Field ${field.radialBins}×${field.angularBins} (r×θ) · ${field.views} views · ` +
      `+1 lobe ${field.lobes.plusOneDeg === null ? "trapped (TIR)" : field.lobes.plusOneDeg.toFixed(2) + "°"} · ` +
      `dispersion ${field.lobes.plusOneDispersionDeg.toFixed(2)}° · dark field ${(field.darkFieldRatio * 100).toFixed(1)}% · ` +
      `crosstalk ×${field.crosstalk.toFixed(2)}${field.blurWarning ? " ⚠ angular blur" : ""}`;
  } else {
    ($("fieldInfo") as HTMLElement).textContent = "Image relief preview — encode still uses the selected 3D model.";
  }
}

async function backend(): Promise<{ platform: () => Promise<Record<string, unknown>>; encode: (p: HoloDiscProject, out: string) => Promise<Record<string, unknown>> }> {
  if (window.holodisc) return window.holodisc as unknown as { platform: () => Promise<Record<string, unknown>>; encode: (p: HoloDiscProject, out: string) => Promise<Record<string, unknown>> };
  return {
    platform: async () => (await fetch("/api/platform")).json() as Promise<Record<string, unknown>>,
    encode: async (p: HoloDiscProject, out: string) =>
      (await fetch("/api/encode", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ project: p, outPath: out }) })).json() as Promise<Record<string, unknown>>,
  };
}

async function refreshDrives(): Promise<void> {
  try {
    const info = await (await backend()).platform();
    const drives = (info.drives as { path: string; model?: string }[] | undefined) ?? [];
    const tools = (info.tools as Record<string, boolean> | undefined) ?? {};
    ($("platformBadge") as HTMLElement).textContent = `Platform: ${String(info.platform ?? "?")} · xorriso=${tools.xorriso} cdrskin=${tools.cdrskin} wodim=${tools.wodim} cdrecord=${tools.cdrecord}`;
    ($("drives") as HTMLElement).innerHTML = drives.length
      ? drives.map((d) => `<div>${d.path}${d.model ? ` — ${d.model}` : ""}</div>`).join("")
      : `<span class="note">No optical drive detected — ISO export and dry-run still work.</span>`;
    (window as unknown as { __drives?: unknown }).__drives = drives;
  } catch (err) {
    ($("drives") as HTMLElement).textContent = `Drive detection failed: ${(err as Error).message}`;
  }
}

async function pickSavePath(defaultName: string, filters: { name: string; extensions: string[] }[]): Promise<string | null> {
  if (window.holodisc) {
    return window.holodisc.saveDialog({ title: "Save", defaultPath: defaultName, filters });
  }
  const name = window.prompt("Save path (web mode — enter a path on the server machine):", defaultName);
  return name;
}

async function pickOpenPath(filters: { name: string; extensions: string[] }[]): Promise<string | null> {
  if (window.holodisc) return window.holodisc.openDialog({ filters });
  const name = window.prompt("Open path (web mode — enter a path on the server machine):");
  return name;
}

for (const id of ["model", "renderStyle", "views", "brilliance", "elevation", "tilt", "clusters", "title"]) {
  $(id).addEventListener("input", () => { syncOutputs(); renderPreview(); });
}

$("imageFile").addEventListener("change", async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const bitmap = await createImageBitmap(file);

  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  c.getContext("2d")!.drawImage(bitmap, 0, 0, 512, 256);
  imageCanvas = c;
  project.imageDataUrl = undefined; // preview only; not embedded in saved projects yet
  status(`Loaded image ${file.name} (${bitmap.width}×${bitmap.height}) for relief preview.`);
  renderPreview();
});

$("saveProject").addEventListener("click", async () => {
  const p = readProjectFromUi();
  const path = await pickSavePath(`${p.title.replace(/[^\w-]+/g, "_")}.holodisc.json`, [{ name: "HoloDisc project", extensions: ["holodisc.json", "json"] }]);
  if (!path) return;
  if (window.holodisc) {
    await window.holodisc.writeProjectFile(path, p);
  } else {
    status("Web mode: project save to an arbitrary server path is not implemented — use Electron for file dialogs.");
    return;
  }
  status(`Saved project to ${path}`);
});

$("openProject").addEventListener("click", async () => {
  const path = await pickOpenPath([{ name: "HoloDisc project", extensions: ["holodisc.json", "json"] }]);
  if (!path || !window.holodisc) {
    status("Web mode: opening a project file needs Electron (file dialogs).");
    return;
  }
  const p = await window.holodisc.readProjectFile(path);
  applyProjectToUi(p);
  renderPreview();
  status(`Opened ${path}`);
});

$("exportIso").addEventListener("click", async () => {
  const p = readProjectFromUi();
  const path = await pickSavePath("holodisc.iso", [{ name: "ISO image", extensions: ["iso"] }]);
  if (!path) return;
  status("Encoding ISO…");
  try {
    const result = await (await backend()).encode(p, path);
    log(
      `ISO → ${String(result.outPath)}\n${Number(result.bytes) / 1048576} MiB · ${String(result.clusters)} clusters · ` +
      `PSN 0x${Number(result.psnStart).toString(16).toUpperCase()}–0x${Number(result.psnEnd).toString(16).toUpperCase()} · ` +
      `${Number(result.ms).toFixed(0)} ms\nSHA-256 ${String(result.sha256)}`,
    );
    status("ISO exported.");
  } catch (err) {
    status(`Export failed: ${(err as Error).message}`);
  }
});

$("burnBtn").addEventListener("click", async () => {
  const info = await (await backend()).platform();
  const drives = (info.drives as { path: string }[] | undefined) ?? [];
  const drive = drives[0]?.path ?? (info.platform === "win32" ? "E:" : "/dev/sr0");
  const dry = ($("dryRun") as HTMLInputElement).checked;
  const p = readProjectFromUi();
  const out = "holodisc.iso";
  const cmds = info.platform === "win32"
    ? `Windows burning is handled by HoloDisc Studio for Windows (apps/windows, native SPTI) — no CLI burner here. Drive ${drive}.`
    : info.platform === "darwin"
      ? `macOS burning is handled by HoloDisc for macOS (apps/macos, native IOKit SCSI). Drive ${drive}.`
      : `xorriso -as cdrecord -v dev=${drive} -dao ${out}\ncdrskin -v dev=${drive} stream_recording=on -dao ${out}`;
  ($("burnOut") as HTMLPreElement).textContent =
    (dry ? "DRY RUN — nothing is written. Export the ISO first, then run:\n" : "WARNING: real burn is not executed by this build. Run the command below yourself after reviewing it:\n") +
    cmds +
    `\n\nProject: ${p.title} · ${p.clusters} clusters · drive ${drive} · platform ${String(info.platform)}`;
});

syncOutputs();
renderPreview();
void refreshDrives();
