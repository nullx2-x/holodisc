// Bundle renderer.ts (browser) with esbuild into dist/renderer/renderer.js.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
await build({
  entryPoints: [join(root, "src/renderer.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  outfile: join(root, "dist/renderer/renderer.js"),
  sourcemap: false,
  logLevel: "info",
});
