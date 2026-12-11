/**
 * Fallback web mode: `npm run start:web` (or `node dist/server.js`).
 * Serves the same renderer UI over HTTP and the same core-bridge over
 * /api/*, so the studio is usable — and headless-checkable — on any machine
 * without installing Electron. No external dependencies (node:http only).
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { encodeProjectIso, platformInfo } from "./core-bridge";
import { validateProject } from "./project";

const PORT = Number(process.env.HOLODISC_PORT ?? 18770);
const ROOT = join(__dirname, "renderer");
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
};

function send(res: ServerResponse, status: number, body: string | Buffer, type = "text/plain; charset=utf-8"): void {
  res.writeHead(status, { "content-type": type });
  res.end(body);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/api/platform") {
      send(res, 200, JSON.stringify(platformInfo()), "application/json");
      return;
    }
    if (url.pathname === "/api/encode" && req.method === "POST") {
      const body = JSON.parse(await readBody(req)) as { project: unknown; outPath: string };
      const result = await encodeProjectIso({ project: validateProject(body.project), outPath: body.outPath });
      send(res, 200, JSON.stringify(result), "application/json");
      return;
    }
    if (url.pathname === "/api/health") {
      send(res, 200, JSON.stringify({ ok: true, mode: "web" }), "application/json");
      return;
    }
    const file = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\//, "");
    const path = join(ROOT, file);
    if (!path.startsWith(ROOT) || !existsSync(path)) {
      send(res, 404, "not found");
      return;
    }
    send(res, 200, readFileSync(path), MIME[extname(path)] ?? "application/octet-stream");
  } catch (err) {
    send(res, 500, `holodisc server error: ${(err as Error).message}`);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`HoloDisc Studio (web mode) at http://127.0.0.1:${PORT}/`);
});
