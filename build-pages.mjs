import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Build script for Cloudflare Pages (advanced mode _worker.js).
// Wraps the upstream Worker entry so that ACME/DCV validation paths reach
// Pages' asset handler instead of being proxied to Pixiv.
const src = readFileSync("cloudflare-worker-pixiv-proxy.js", "utf8");
const marker = "async fetch(request, env, ctx) {";
if (!src.includes(marker)) {
  throw new Error("fetch handler signature not found; upstream may have changed");
}

const bypass = `${marker}
    const __path = new URL(request.url).pathname;
    if (
      __path.startsWith("/.well-known/acme-challenge/") ||
      __path.startsWith("/.well-known/pki-validation/")
    ) {
      return env.ASSETS.fetch(request);
    }`;

const out = src.replace(marker, bypass);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/_worker.js", out);
writeFileSync(
  "dist/_routes.json",
  JSON.stringify({
    version: 1,
    include: ["/*"],
    exclude: ["/.well-known/acme-challenge/*", "/.well-known/pki-validation/*"],
  })
);
console.log("built dist/_worker.js", out.length, "bytes");
