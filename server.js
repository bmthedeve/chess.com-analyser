import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const CHESS_API_ROOT = "https://api.chess.com/pub";
const UPSTREAM_TIMEOUT_MS = 15000;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://${request.headers.host}`);

    if (request.method === "GET" && url.pathname.startsWith("/api/")) {
      await handleApiRequest(url, response);
      return;
    }

    if (request.method !== "GET") {
      sendJson(response, 405, { error: "Method not allowed" });
      return;
    }

    await serveStatic(url.pathname, response);
  } catch (error) {
    sendJson(response, 500, {
      error: "Internal server error",
      details: error instanceof Error ? error.message : String(error),
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Chess review dashboard running at http://${HOST}:${PORT}`);
});

async function handleApiRequest(url, response) {
  if (url.pathname === "/api/health") {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (url.pathname.startsWith("/api/player/")) {
    const proxiedPath = url.pathname.replace(/^\/api/, "");
    await proxyChessCom(`${CHESS_API_ROOT}${proxiedPath}`, response);
    return;
  }

  if (url.pathname === "/api/archive") {
    const archiveUrl = url.searchParams.get("url") || "";
    if (!archiveUrl.startsWith(`${CHESS_API_ROOT}/player/`)) {
      sendJson(response, 400, { error: "Invalid archive URL" });
      return;
    }

    await proxyChessCom(archiveUrl, response);
    return;
  }

  if (url.pathname === "/api/analyze-game") {
    sendJson(response, 501, {
      error: "Engine analysis is not implemented yet.",
      next_step: "Add a Stockfish-backed analysis endpoint here.",
    });
    return;
  }

  sendJson(response, 404, { error: "API route not found" });
}

async function proxyChessCom(targetUrl, response) {
  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        "User-Agent": "chess-review-dashboard/0.1",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    const text = await upstream.text();
    response.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    response.end(text);
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    sendJson(response, isTimeout ? 504 : 502, {
      error: isTimeout ? "Upstream request to Chess.com timed out" : "Upstream request to Chess.com failed",
      targetUrl,
      details: error instanceof Error ? error.message : String(error),
    });
  }
}

async function serveStatic(pathname, response) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const resolvedPath = path.resolve(__dirname, `.${safePath}`);

  if (!resolvedPath.startsWith(__dirname)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  try {
    const file = await readFile(resolvedPath);
    const extension = path.extname(resolvedPath);
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
    });
    response.end(file);
  } catch {
    sendJson(response, 404, { error: "File not found" });
  }
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(payload));
}
