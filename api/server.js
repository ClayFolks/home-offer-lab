// Made by Farbod Yekta.
/**
 * Home Offer Lab REST API (Node built-in http, zero dependencies).
 *
 *   GET  /api/health          service status
 *   GET  /api/presets         metro and stress-test presets
 *   GET  /api/presets/:id     one preset
 *   GET  /api/defaults        default assumptions and cost/tax benchmarks
 *   POST /api/simulate        rent-vs-buy simulation: summary, yearly amortization & equity,
 *                             net-worth series, break-even
 *
 * When run with "npm start" it also serves the /web PWA at http://localhost:3000.
 */
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

// calc.js is a classic UMD script shared with the browser. The package is "type": "module",
// so evaluate it in a CommonJS-style context to get its exports.
const here = path.dirname(fileURLToPath(import.meta.url));
function loadCalc() {
  const code = readFileSync(path.join(here, "..", "web", "calc.js"), "utf8");
  const mod = { exports: {} };
  vm.runInNewContext(code, { module: mod, exports: mod.exports }, { filename: "calc.js" });
  return mod.exports;
}
const Calc = loadCalc();

const root = path.resolve(here, "..");

export function loadData(dir) {
  const base = dir || path.join(root, "data");
  const read = (name) => JSON.parse(readFileSync(path.join(base, name + ".json"), "utf8"));
  return { presets: read("presets"), defaults: read("tax_and_cost_defaults") };
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

function sendJSON(res, status, body) {
  res.writeHead(status, Object.assign({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  }, CORS));
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error("Request body too large"), { status: 413, code: "payload_too_large" }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Body must be valid JSON"), { status: 400, code: "bad_request" }));
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(res, pathname) {
  const webRoot = path.join(root, "web");
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(webRoot, rel));
  if (!file.startsWith(webRoot + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}

/**
 * Build a scenario from a POST body. Accepts { presetId, scenario: {...} },
 * { presetId, ...fields } or a flat scenario object.
 */
export function scenarioFromBody(body, db) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw Object.assign(new Error("Body must be a JSON object"), { status: 400, code: "bad_request" });
  }
  let base = Object.assign({}, Calc.DEFAULTS, (db.defaults && db.defaults.defaults) || {});
  let preset = null;
  if (body.presetId !== undefined) {
    preset = db.presets.presets.find((p) => p.id === body.presetId);
    if (!preset) {
      throw Object.assign(new Error("Unknown presetId: " + String(body.presetId)), { status: 404, code: "preset_not_found" });
    }
    base = Object.assign({}, base, preset.scenario || {});
  }
  const fields = body.scenario && typeof body.scenario === "object" ? body.scenario : body;
  const overrides = {};
  for (const k of Object.keys(fields)) {
    if (k === "presetId" || k === "scenario" || k === "includeSeries") continue;
    overrides[k] = fields[k];
  }
  const norm = Calc.normalizeScenario(overrides, base);
  return { scenario: norm.scenario, preset };
}

export function createServer(options) {
  const opts = options || {};
  const db = opts.data || loadData();

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (req.method === "OPTIONS") {
      res.writeHead(204, CORS);
      res.end();
      return;
    }

    try {
      if (pathname === "/api" || pathname.startsWith("/api/")) {
        if (req.method !== "GET" && req.method !== "POST") {
          return sendJSON(res, 405, { error: "method_not_allowed", message: "Use GET or POST" });
        }

        if (pathname === "/api/health" && req.method === "GET") {
          return sendJSON(res, 200, { ok: true, service: "home-offer-lab", presets: db.presets.presets.length });
        }

        if (pathname === "/api/presets" && req.method === "GET") {
          return sendJSON(res, 200, { count: db.presets.presets.length, presets: db.presets.presets });
        }

        if (pathname.startsWith("/api/presets/") && req.method === "GET") {
          const id = decodeURIComponent(pathname.slice("/api/presets/".length));
          const preset = db.presets.presets.find((p) => p.id === id);
          if (!preset) return sendJSON(res, 404, { error: "preset_not_found", message: "Unknown preset: " + id });
          return sendJSON(res, 200, preset);
        }

        if (pathname === "/api/defaults" && req.method === "GET") {
          return sendJSON(res, 200, db.defaults);
        }

        if (pathname === "/api/simulate") {
          if (req.method !== "POST") {
            return sendJSON(res, 405, { error: "method_not_allowed", message: "POST a JSON scenario to /api/simulate" });
          }
          const body = await readBody(req);
          const { scenario, preset } = scenarioFromBody(body, db);
          const result = Calc.simulate(scenario);
          const includeSeries = !(body && body.includeSeries === false) && url.searchParams.get("series") !== "0";
          const out = {
            presetId: preset ? preset.id : null,
            scenario: result.scenario,
            warnings: result.warnings,
            summary: result.summary,
            amortization: result.yearly,
          };
          if (includeSeries) out.series = result.series;
          return sendJSON(res, 200, out);
        }

        return sendJSON(res, 404, { error: "not_found", message: "Unknown endpoint " + pathname });
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
        res.end("Method not allowed");
        return;
      }
      serveStatic(res, pathname);
    } catch (err) {
      const status = err && err.status ? err.status : 500;
      sendJSON(res, status, { error: (err && err.code) || "server_error", message: err && err.message ? err.message : "Unexpected error" });
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => {
    console.log("Home Offer Lab running at http://localhost:" + port);
  });
}
