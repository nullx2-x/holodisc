import { contextBridge, ipcRenderer } from "electron";
import type { HoloDiscProject } from "./project";

const api = {
  platform: () => ipcRenderer.invoke("holodisc:platform"),
  encode: (project: HoloDiscProject, outPath: string) => ipcRenderer.invoke("holodisc:encode", { project, outPath }),
  saveDialog: (opts: unknown) => ipcRenderer.invoke("holodisc:saveDialog", opts),
  openDialog: (opts: unknown) => ipcRenderer.invoke("holodisc:openDialog", opts),
  readProjectFile: (path: string) => ipcRenderer.invoke("holodisc:readProjectFile", path),
  writeProjectFile: (path: string, project: HoloDiscProject) => ipcRenderer.invoke("holodisc:writeProjectFile", path, project),
};

contextBridge.exposeInMainWorld("holodisc", api);
export type HolodiscApi = typeof api;
