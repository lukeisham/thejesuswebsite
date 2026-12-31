// Throwaway local dev proxy — serves a static directory and forwards
// /api/* paths to the Express API server, stripping the /api prefix (exactly
// what deploy/nginx.conf does). This means the frontend uses the same
// /api/passkey/... URL shape locally as in production — no path-mismatch bugs
// can hide in local dev.
//
// Usage:  node dev-proxy.js [staticRoot] [port]
//   staticRoot — directory to serve (default: "admin")
//   port       — proxy listen port (default: 4174)
//
// Not for production use; don't wire this into deploy.sh.
const http = require("http");
const fs = require("fs");
const path = require("path");

const STATIC_ROOT = path.join(__dirname, process.argv[2] || "admin");
const FRONTEND_ROOT = path.join(__dirname, "frontend");
const API_TARGET = {
  host: "127.0.0.1",
  port: Number(process.env.API_PORT || 3000),
};
const PROXY_PORT = Number(process.argv[3] || process.env.PROXY_PORT || 4174);

const MIME = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

/**
 * Maps a decoded URL path to a file under `root`, or returns null when the
 * path climbs out of it (`/../`), so a request can never read the rest of the
 * machine. Exported for api/tests/dev-proxy.test.js.
 * @param {string} root - Absolute directory that may be served.
 * @param {string} urlPath - Decoded request path, starting with "/".
 * @returns {string|null} Absolute file path inside `root`, or null.
 */
function resolveInside(root, urlPath) {
  const pagePath = urlPath.endsWith("/") ? urlPath + "index.html" : urlPath;
  const filePath = path.resolve(root, "." + pagePath);
  // A prefix check on the resolved path is the form of guard that CodeQL's
  // path-injection query accepts; another form reopens a code scanning alert.
  if (!filePath.startsWith(root + path.sep)) return null;
  return filePath;
}

const server = http.createServer((req, res) => {
  // Mirror nginx: requests to /api/* are proxied to the Express server with
  // the /api prefix stripped, so Express sees its bare routes (/passkey/...,
  // /auth/..., etc.) just as in production (see deploy/nginx.conf).
  if (req.url.startsWith("/api/")) {
    const strippedPath = req.url.slice(4); // remove "/api" prefix (4 chars)
    const proxyReq = http.request(
      {
        ...API_TARGET,
        method: req.method,
        path: strippedPath,
        headers: req.headers,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res);
      },
    );
    proxyReq.on("error", (err) => {
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error: "Proxy could not reach API: " + err.message,
        }),
      );
    });
    req.pipe(proxyReq);
    return;
  }

  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const filePath = resolveInside(STATIC_ROOT, urlPath);
  const notFound = () => {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  };
  const serveFile = (fp, fallback) => {
    if (!fp) return fallback ? serveFile(fallback, null) : notFound();
    fs.readFile(fp, (err, data) => {
      if (err) return fallback ? serveFile(fallback, null) : notFound();
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(fp)] || "application/octet-stream",
      });
      res.end(data);
    });
  };
  // Mirror nginx: /assets/* always resolves against frontend/, even when the
  // static root is admin/ (see deploy/nginx.conf). /evidence/* falls back to it
  // too, because the admin diagram dashboard loads those pages for its preview.
  serveFile(
    filePath,
    urlPath.startsWith("/assets/") || urlPath.startsWith("/evidence/")
      ? resolveInside(FRONTEND_ROOT, urlPath)
      : null,
  );
});

if (require.main === module) {
  server.listen(PROXY_PORT, () => {
    console.log(
      "Dev proxy on http://localhost:" +
        PROXY_PORT +
        " -> API on :" +
        API_TARGET.port,
    );
  });
}

module.exports = { resolveInside };
