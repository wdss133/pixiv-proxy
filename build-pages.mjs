import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Build script for Cloudflare Pages (advanced mode _worker.js).
// - ACME/DCV validation paths go to Pages assets instead of the worker
// - API requests (app-api.pixiv.net) can be routed via a relay (PIXIV_RELAY_BASE)
const src = readFileSync("cloudflare-worker-pixiv-proxy.js", "utf8");
const marker = "async fetch(request, env, ctx) {";
if (!src.includes(marker)) {
  throw new Error("fetch handler signature not found; upstream may have changed");
}

const relayBase = (process.env.PIXIV_RELAY_BASE || "").replace(/\/$/, "");
const relayKey = process.env.PIXIV_RELAY_KEY || "";

const bypass = `${marker}
    const __path = new URL(request.url).pathname;
    if (
      __path.startsWith("/.well-known/acme-challenge/") ||
      __path.startsWith("/.well-known/pki-validation/")
    ) {
      return env.ASSETS.fetch(request);
    }`;
let out = src.replace(marker, bypass);

if (relayBase) {
  const targetMarker = "const targetUrl = `https://${targetHost}${path}${url.search}`;";
  if (!out.includes(targetMarker)) {
    throw new Error("targetUrl marker not found; upstream may have changed");
  }
  const replacement = `const __relayBase = ${JSON.stringify(relayBase)};
    const __relayKey = ${JSON.stringify(relayKey)};
    const targetUrl =
      targetHost === PIXIV_IMAGE_HOST || !__relayBase
        ? \`https://\${targetHost}\${path}\${url.search}\`
        : \`\${__relayBase}/api?h=\${encodeURIComponent(targetHost)}&p=\${encodeURIComponent(path + url.search)}\`;`;
  out = out.replace(targetMarker, replacement);
  const headerMarker = "headers.set('App-Version', '7.13.3');";
  if (!out.includes(headerMarker)) {
    throw new Error("header marker not found; upstream may have changed");
  }
  out = out.replace(
    headerMarker,
    `${headerMarker}
    if (targetHost !== PIXIV_IMAGE_HOST && __relayKey) {
      headers.set('x-relay-key', __relayKey);
    }`
  );
}

mkdirSync("dist", { recursive: true });
writeFileSync("dist/_worker.js", out);
console.log("built dist/_worker.js", out.length, "bytes; relay:", relayBase ? "on" : "off");
