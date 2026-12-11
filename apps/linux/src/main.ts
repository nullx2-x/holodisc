import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { join } from "node:path";
import { encodeProjectIso, platformInfo, readTextFile, writeTextFile } from "./core-bridge";
import { importMacOsProjectJson, serializeProject, validateProject, type HoloDiscProject } from "./project";

let win: BrowserWindow | null = null;

function createWindow(): void {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    title: "HoloDisc Studio (Windows / Linux)",
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  void win.loadFile(join(__dirname, "renderer", "index.html"));
  win.on("closed", () => {
    win = null;
  });
}

void app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("holodisc:platform", () => platformInfo());

ipcMain.handle("holodisc:encode", async (_e, req: { project: HoloDiscProject; outPath: string }) => {
  const project = validateProject(req.project);
  return encodeProjectIso({ project, outPath: req.outPath });
});

ipcMain.handle("holodisc:saveDialog", async (_e, opts: { title: string; defaultPath: string; filters: { name: string; extensions: string[] }[] }) => {
  const r = await dialog.showSaveDialog(opts);
  return r.canceled ? null : r.filePath;
});

ipcMain.handle("holodisc:openDialog", async (_e, opts: { filters: { name: string; extensions: string[] }[] }) => {
  const r = await dialog.showOpenDialog({ ...opts, properties: ["openFile"] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle("holodisc:readProjectFile", async (_e, path: string) => {
  const text = readTextFile(path);
  const raw: unknown = JSON.parse(text);
  // macOS .holodisc project.json has no "app" field; desktop files do.
  if (typeof raw === "object" && raw !== null && (raw as Record<string, unknown>).app === "holodisc-desktop") {
    return validateProject(raw);
  }
  return importMacOsProjectJson(raw);
});

ipcMain.handle("holodisc:writeProjectFile", async (_e, path: string, project: HoloDiscProject) => {
  writeTextFile(path, serializeProject(validateProject(project)));
  return true;
});
