// Bundle Electron main / preload / web server with esbuild (handles ../src imports).
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
await build({
  entryPoints: [join(root, "src/main.ts"), join(root, "src/preload.ts"), join(root, "src/server.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  outdir: join(root, "dist"),
  external: ["electron"],
  logLevel: "info",
});
