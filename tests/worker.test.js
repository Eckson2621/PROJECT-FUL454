import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { fileURLToPath } from "node:url";

test("health endpoint returns the FUL454 service status without caching", async () => {
  const response = await worker.fetch(new Request("https://ful454.example/health"), {
    ASSETS: { fetch: async () => { throw new Error("Assets must not be called for health"); } }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    app: "FUL454",
    service: "cloudflare-worker"
  });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("health endpoint includes baseline security headers", async () => {
  const response = await worker.fetch(new Request("https://ful454.example/health"), {
    ASSETS: { fetch: async () => new Response("unused") }
  });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.match(response.headers.get("strict-transport-security") || "", /max-age=31536000/);
  assert.equal(response.headers.get("permissions-policy"), "camera=(), microphone=(), geolocation=()");
});

test("static asset responses preserve body/status and receive security headers", async () => {
  const assetResponse = new Response("FUL454 homepage", {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" }
  });
  const response = await worker.fetch(new Request("https://ful454.example/"), {
    ASSETS: { fetch: async () => assetResponse }
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "FUL454 homepage");
  assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(response.headers.get("cache-control"), "public, max-age=60");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("x-permitted-cross-domain-policies"), "none");
});

test("asset errors are not disguised as successful responses", async () => {
  const response = await worker.fetch(new Request("https://ful454.example/missing"), {
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) }
  });
  assert.equal(response.status, 404);
  assert.equal(await response.text(), "Not found");
});

test("all inline browser scripts parse and the listing report flow is wired", () => {
  const htmlPath = fileURLToPath(new URL("../public/index.html", import.meta.url));
  const html = readFileSync(htmlPath, "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1])
    .filter(source => source.trim());
  assert.ok(scripts.length >= 2, "expected application and language scripts");
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new Script(source, { filename: `public-inline-${index + 1}.js` }));
  });
  assert.match(html, /submitListingReport/);
  assert.match(html, /loadAdminReports/);
  assert.match(html, /listing_reports/);
  assert.match(html, /browsePagination/);
  assert.match(html, /BROWSE_PAGE_SIZE/);
});


test("FUL454 Center activity reporter uses the authenticated ingestion contract", () => {
  const html = readFileSync(fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
  assert.match(html, /action:"system_activity_ingest"/);
  assert.match(html, /app_name:"PROJECT FUL454"/);
  assert.ok(html.includes('"Authorization":"Bearer "+accessToken'));
  assert.match(html, /ful454_registration_pending/);
  assert.ok(html.includes("reportEamActivity('login',data.session.access_token)"));
});

test("PWA cache retention keeps the user-selected version and newest available version", () => {
  const swPath = fileURLToPath(new URL("../public/sw.js", import.meta.url));
  const source = readFileSync(swPath, "utf8");
  const start = source.indexOf("function cacheVersion(");
  const end = source.indexOf("function openVersionDb(", start);
  assert.ok(start >= 0 && end > start, "PWA cache helpers must exist");
  const context = {};
  const helperSource = 'const CACHE_PREFIX = "ful454-pwa-shell-";\\n' + source.slice(start, end);
  new Script(helperSource + `
    globalThis.result = [
      retainedCaches(["ful454-pwa-shell-v6", "ful454-pwa-shell-v7", "ful454-pwa-shell-v8", "other-cache"], "ful454-pwa-shell-v8").sort(),
      retainedCaches(["ful454-pwa-shell-v6", "ful454-pwa-shell-v7", "ful454-pwa-shell-v8"], "ful454-pwa-shell-v7").sort()
    ];
  `).runInNewContext(context);
  assert.deepEqual(Array.from(context.result[0]), ["ful454-pwa-shell-v7", "ful454-pwa-shell-v8"]);
  assert.deepEqual(Array.from(context.result[1]), ["ful454-pwa-shell-v7", "ful454-pwa-shell-v8"]);
});
