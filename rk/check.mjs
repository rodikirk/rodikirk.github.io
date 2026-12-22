// Drift check for an app that holds a copy of rk-design. Copied into each app by rk-design's tools/sync.mjs; do not edit here.
//   node rk/check.mjs
// Fails (exit 1) when (a) a copied file was edited by hand, or (b) rk-design has moved on and this copy is behind.
// It finds rk-design beside the app (../rk-design) or at $RK_DESIGN. If it is not on this machine, only (a) is checked.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), app = path.resolve(here, "..");
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 16);
let v; try { v = JSON.parse(fs.readFileSync(path.join(here, "VERSION.json"), "utf8")); } catch (e) { console.error("rk-design copy has no VERSION.json: run rk-design's tools/sync.mjs --write"); process.exit(1); }
const problems = [];
for (const [f, h] of Object.entries(v.files)) {
  const p = path.join(here, f);
  if (!fs.existsSync(p)) problems.push(`${f} is missing`); else if (sha(p) !== h) problems.push(`${f} was edited here; change rk-design instead and sync`);
}
const src = [process.env.RK_DESIGN, path.resolve(app, "../rk-design")].filter(Boolean).find((d) => fs.existsSync(path.join(d, "tokens/tokens.json")));
if (src) {
  const latest = JSON.parse(fs.readFileSync(path.join(src, "tokens/tokens.json"), "utf8")).version;
  if (latest !== v.version) problems.push(`this copy is ${v.version}; rk-design is ${latest}. In rk-design run: make && node tools/sync.mjs --write`);
  else for (const [f, from] of [["rk.css", "dist/rk.css"], ["rk.js", "dist/rk.js"]])
    if (fs.existsSync(path.join(src, from)) && sha(path.join(src, from)) !== v.files[f]) problems.push(`${f} differs from rk-design's current build at the same version number. In rk-design run: make && node tools/sync.mjs --write`);
}
if (problems.length) { console.error("rk-design copy: " + problems.length + " problem" + (problems.length === 1 ? "" : "s") + "\n- " + problems.join("\n- ")); process.exit(1); }
console.log(`rk-design copy ${v.version}: in step` + (src ? "" : " (rk-design is not on this machine, so only hand edits were checked)"));
