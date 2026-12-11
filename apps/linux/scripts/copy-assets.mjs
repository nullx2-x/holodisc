// Copy the renderer HTML into dist/renderer/.
import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(root, "dist/renderer"), { recursive: true });
copyFileSync(join(root, "src/renderer/index.html"), join(root, "dist/renderer/index.html"));
console.log("copied index.html -> dist/renderer/index.html");
