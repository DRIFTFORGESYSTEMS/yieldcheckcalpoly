/**
 * Copies apps/YieldList/dist → ./dist so Cloudflare Pages "Output directory: dist" works
 * when the build root is the monorepo (wrangler.toml may also set pages_build_output_dir).
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const src = path.join(root, "apps", "YieldList", "dist");
const dest = path.join(root, "dist");

if (!fs.existsSync(src)) {
  console.error("[sync-yieldlist-dist] Missing build output:", src);
  process.exit(1);
}
fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
console.log("[sync-yieldlist-dist] Copied to", dest);
