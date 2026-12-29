// The wall. One fixed, head-on view, as in the album's cover and videos: a painted block wall with a slate band, a black patch, one pale disc, a man with a tin of
// paint, the pavement and the kerb. The three parts are three rows of it. Black paint covers more of a row the further its style is from folk, so the
// original is close to the cover. What is written on the wall is dark on bare block and pale on black, whichever is behind it.
//   S.pos[i]   where part i stands: -2 folk, -1 psychedelic, 0 original, 1 rock, 2 metal, and anywhere between
//   S.wet[i]   how much of it goes into the spring, 0 to 1    S.ring[i]  how much is still ringing    S.hit[i]  how loud it is now    S.t  seconds into the loop
const C = { block: "#cfccbf", mortar: "#aeab9f", slate: "#8790a3", cream: "#c4c1b2", paint: "#111318", chalk: "#eeece3", disc: "#aebdd6", sky: "#8fb5e8", storm: "#4a4f5b", path: "#85878a", kerb: "#26282b", road: "#4a4f54", flag: "#e2482f", blue: "#24398f" };
const STYLES = [{ name: "folk" }, { name: "psychedelic" }, { name: "original" }, { name: "rock" }, { name: "metal" }];
//                       folk  psy   orig  rock  metal
const LOOK = { cover: [0.0, 0.46, 0.9, 1.0, 1.0], thick: [1.0, 0.85, 0.9, 4.2, 1.5], jag: [0, 0, 0, 0, 1], wave: [0, 1, 0, 0, 0], echo: [0, 1, 0, 0, 0], soot: [0, 0, 0, 0.12, 1], dense: [0.55, 0.8, 1, 0.62, 2], loose: [1, 1, 0, 0, 0] };
const ONDARK = ["#eeece3", "#a9c6f2", "#eeece3", "#f0563c", "#ffffff"], ONWALL = ["#191a1d", "#24398f", "#191a1d", "#a32414", "#191a1d"];
const PARTS = ["top", "bass", "drums"].map((name) => ({ name })), N = PARTS.length;
const NAMES = { top: ["top", "guitars", "flute", "strings"], bass: ["bass", "bass", "sitar", "moog"], drums: ["drums", "drums", "drums", "drums"] };   // what the original of each part is called, song by song (from 1)
const hash = (a, b = 0, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, f) => a + (b - a) * f, mod = (n, m) => ((n % m) + m) % m, smooth = (f) => f * f * (3 - 2 * f);
const between = (pos) => { const v = clamp(pos + 2, 0, 4), a = Math.min(3, Math.floor(v)); return [a, a + 1, v - a]; };
const look = (pos) => { const [a, b, f] = between(pos); return Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, mix(v[a], v[b], smooth(f))])); };
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), blend = (a, b, f) => { const [p, q] = [rgb(a), rgb(b)]; return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], f)))})`; }, shade = (set, pos) => { const [a, b, f] = between(pos); return blend(set[a], set[b], f); };
const rough = (x, seed) => { const i = Math.floor(x), f = smooth(x - i); return mix(hash(i, seed), hash(i + 1, seed), f); };   // slow noise, 0 to 1
const still = matchMedia("(prefers-reduced-motion: reduce)"), COLUMN = 76;   // COLUMN: room on the right for solo, mute and spring

// Where everything is. A row is a third of the wall.
function plan(W, H) { const tile = H < 130, sky = tile ? H * 0.1 : Math.max(16, H * 0.075), path = tile ? H * 0.1 : Math.max(26, H * 0.085), top = sky, base = H - path; return { W, H, sky, top, base, wall: base - top, row: (base - top) / N, kerb: tile ? H * 0.03 : Math.max(6, H * 0.016) }; }
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
// Holes for chalk and for dry paint: where they are, the wall shows through.
let grain = null;
function holes() { if (grain) return grain; const n = 220; grain = canvas(n, n); const g = grain.getContext("2d"), d = g.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = hash(x, y, 3) * 0.72 + rough(x / 5, Math.floor(y / 3)) * 0.4; d.data[(y * n + x) * 4 + 3] = v > 0.86 ? 200 : v > 0.7 ? 80 : 0; } g.putImageData(d, 0, 0); return grain; }

// The bare wall, drawn once for each size.
const walls = new Map();
function bare(W, H, d) {
  const key = [W, H, d].join(); if (walls.has(key)) return walls.get(key); if (walls.size > 8) walls.clear();
  const c = canvas(W * d, H * d), g = c.getContext("2d"), P = plan(W, H); g.scale(d, d);
  const bh = P.wall / 15, bw = bh * 2.15; g.fillStyle = C.mortar; g.fillRect(0, P.top, W, P.wall);
  for (let r = 0; r < 15; r++) { const y = P.top + r * bh, band = r >= 5 && r < 10; for (let x = -((r % 2) * bw) / 2, k = 0; x < W; x += bw, k++) { g.fillStyle = blend(band ? C.slate : r < 5 ? C.block : C.cream, hash(r, k) > 0.5 ? "#ffffff" : "#77766f", hash(r, k, 9) * 0.09); g.fillRect(x + 0.6, y + 0.6, bw - 1.2, bh - 1.2); } }
  g.fillStyle = "rgba(60,58,50,.35)"; g.fillRect(0, P.top, W, Math.max(1.5, H * 0.004));                                    // the coping's shadow
  g.fillStyle = C.path; g.fillRect(0, P.base, W, H - P.base); g.fillStyle = "rgba(20,20,22,.35)"; g.fillRect(0, P.base, W, 2);
  for (let i = 0; i < W / 3; i++) { g.fillStyle = hash(i, 4) > 0.5 ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.14)"; g.fillRect(hash(i) * W, P.base + 2 + hash(i, 2) * (H - P.base - 2), 1.4, 1.2); }
  g.fillStyle = C.kerb; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 9) g.lineTo(x, H - P.kerb + rough(x / 34, 7) * 2.4 - 1.2); g.lineTo(W, H); g.fill();
  g.fillStyle = "#c9c6bb"; for (let i = 0; i < 5; i++) { const x = hash(i, 21) * W; g.fillRect(x, H - P.kerb - 0.5, 6 + hash(i, 22) * 22, 2); }          // chips in the kerb
  walls.set(key, c); return c;
}
function sky(g, P, S) {
  const small = S.small; const mood = S.pos.reduce((a, v) => a + v, 0) / N, dark = smooth(clamp((mood + 0.2) / 2.2, 0, 1)); g.fillStyle = blend(C.sky, C.storm, dark); g.fillRect(0, 0, P.W, P.top + 1); g.save(); g.beginPath(); g.rect(0, 0, P.W, P.top); g.clip();
  const drift = still.matches ? 0 : S.now * 0.0022; for (let i = 0; i < (small ? 3 : 9); i++) { const x = mod(hash(i, 31) + drift * (0.6 + hash(i, 33)), 1.3) * P.W * 1.1 - P.W * 0.15, r = P.top * (0.7 + hash(i, 32) * 1.5), y = P.top * (0.35 + hash(i, 34) * 0.8); g.fillStyle = blend("#ffffff", "#6b707c", dark); g.globalAlpha = 0.85; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + (k - 1.5) * r * 0.9, y + hash(i, k, 5) * r * 0.3, r * (0.7 + hash(i, k) * 0.5), r * 0.46, 0, 0, 7); g.fill(); } }
  g.restore();
}
// The paint on a row: a path with roller edges. It spreads from the middle, sideways first and then up and down, until nothing of the wall is left.
function patch(P, i, cover) {
  const p = new Path2D(); if (cover < 0.01) return p; const wide = clamp(cover * 1.12, 0, 1), tall = clamp(0.5 + cover * 0.62, 0, 1), full = smooth(clamp((cover - 0.86) / 0.14, 0, 1)), mid = P.top + (i + 0.5) * P.row, edge = Math.min(P.W, P.row * 6) * 0.03;
  const l = P.W * (0.5 - wide / 2) - full * edge * 3, r = P.W - l, t = mid - (P.row / 2) * tall - (i ? 1 : full * 9), b = mid + (P.row / 2) * tall + (i < N - 1 ? 1 : full * 6), n = Math.max(8, Math.round((r - l) / 13)), m = Math.max(5, Math.round((b - t) / 9)), join = smooth(clamp((cover - 0.8) / 0.1, 0, 1)), bite = (k, s) => (rough(k / 2.6, s + i) - 0.5) * edge * 0.8 + (hash(k, s, i) - 0.5) * edge * 0.3;
  p.moveTo(l, t); for (let k = 0; k <= n; k++) p.lineTo(mix(l, r, k / n), t + bite(k, 40) * (i ? 1 - join : 1)); for (let k = 0; k <= m; k++) p.lineTo(r + bite(k, 50) * 1.8, mix(t, b, k / m)); for (let k = n; k >= 0; k--) p.lineTo(mix(l, r, k / n), b + bite(k, 60) * (i < N - 1 ? 1 - join : 1)); for (let k = m; k >= 0; k--) p.lineTo(l + bite(k, 70) * 1.8, mix(t, b, k / m)); p.closePath(); return p;
}

// ---------- writing ----------
// One stroke of points [x, y], thicker or thinner, with thorns when it is metal.
function stroke(g, pts, w, jag, seed) {
  if (pts.length < 2) return; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); if (jag < 0.03) return;
  const spike = (x, y, dx, dy, len, base) => { const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l; g.beginPath(); g.moveTo(x - uy * base, y + ux * base); g.lineTo(x + ux * len, y + uy * len); g.lineTo(x + uy * base, y - ux * base); g.fill(); };
  const [a, b] = [pts[0], pts[Math.min(3, pts.length - 1)]], [y, z] = [pts.at(-1), pts[Math.max(0, pts.length - 4)]]; spike(a[0], a[1], a[0] - b[0], a[1] - b[1], w * 7 * jag, w * 0.7); spike(y[0], y[1], y[0] - z[0], y[1] - z[1], w * 11 * jag, w * 0.7);
  for (let k = 3; k < pts.length - 3; k += 4) { const [p, q] = [pts[k], pts[k + 1]], side = hash(k, seed) > 0.5 ? 1 : -1, dx = q[0] - p[0], dy = q[1] - p[1]; spike(p[0], p[1], -dy * side + dx * 0.7, dx * side + dy * 0.7, w * (1.6 + 3.2 * hash(k, seed, 2)) * jag, w * 0.55); }
}
// A word across the width it is given, written as far as `done` (0 to 1).
function word(g, text, x, y, w, h, L, size, S, i, done) {
  const set = [...text].map((ch) => HAND[ch]).filter(Boolean); if (!set.length) return; const total = set.reduce((a, q) => a + q.wide, 0), gap = Math.min(w * 0.045, h * 0.5), unit = Math.min((w - gap * (set.length - 1)) / total, h * 1.5), used = unit * total + gap * (set.length - 1); let at = x + (w - used) / 2;
  const t = still.matches ? 0 : S.now, wide = size * L.thick; g.lineJoin = g.lineCap = L.jag > 0.5 ? "miter" : "round"; if (L.jag > 0.5) g.lineCap = "butt"; g.miterLimit = 6;
  set.forEach((q, n) => {
    const cw = unit * q.wide, share = clamp(done * set.length - n * 0.82, 0, 1), lift = (hash(n, i, 4) - 0.5) * h * 0.05, grow = 1 + (hash(n, i, 6) - 0.5) * 0.07, sag = S.wet[i] * Math.sin(t * 19 + n * 1.3) * h * 0.025;
    const put = (k = 1) => q.strokes.map((s) => s.filter((p) => p[2] <= share).map(([u, v]) => { const px = at + (0.5 + (u - 0.5) * k) * cw + (rough(v * 4 + n * 9, i) - 0.5) * cw * 0.05, py = y + (0.5 + (v - 0.5) * k * grow) * h + lift + sag; return [px + L.wave * Math.sin(v * 7 + t * 1.6 + n) * cw * 0.06 * (1 + S.hit[i]), py + L.wave * Math.sin(u * 6 + t * 1.3) * h * 0.02]; }));
    put().forEach((s, k) => stroke(g, s, wide, L.jag, n * 13 + k)); if (L.echo > 0.05) for (const e of [1, 2]) { g.globalAlpha *= 0.55 * L.echo; put(1 + e * (0.13 + 0.05 * S.hit[i])).forEach((s) => stroke(g, s, wide * 0.6, 0, 0)); g.globalAlpha /= 0.55 * L.echo; }
    at += cw + gap;
  });
}
// The part's sound along the row, the whole loop from left to right. Sent into the spring, the line winds itself into one.
function sound(g, S, i, x, y, w, reach, L, size, small) {
  const [a, b, f] = between(S.pos[i]), A = drawn(i, a), B = drawn(i, b), n = Math.max(30, Math.round(Math.min(small ? 44 : 480, w / 2.6) * Math.min(1, L.dense) * (1 + Math.max(0, L.dense - 1) * 0.5))), pts = [], coil = smooth(clamp(Math.max(S.wet[i], S.ring[i] * 0.45), 0, 1)), t = still.matches ? 0 : S.now, shake = Math.max(S.wet[i] * 0.4, S.ring[i]);
  for (let k = 0; k <= n; k++) { const u = k / n, j = Math.min(479, Math.floor(u * 480)), v = mix(A[j][0], B[j][0], f) / 99, bright = mix(A[j][1], B[j][1], f) / 99, near = S.live ? Math.exp(-(((u - S.t / S.long) * w) ** 2) / (2 * (reach * 0.8) ** 2)) : 0, up = (k % 2 ? 1 : -1) * (0.55 + 0.45 * hash(k, i, 8)) * (0.06 + v * (0.82 + 0.4 * near * S.hit[i])) * (1 + L.jag * 0.35 * (hash(k, 5) - 0.3)); pts.push([x + u * w, y + clamp(up, -1.15, 1.15) * reach * (1 - coil), 0.55 + 0.75 * (1 - bright) * v]); }
  g.lineJoin = L.jag > 0.5 ? "miter" : "round"; g.lineCap = "round"; g.miterLimit = 12; const line = size * mix(L.thick, 1.7, L.thick > 2 ? 0.45 : 0) * 0.75;
  if (coil < 0.985) for (const e of L.echo > 0.05 ? [0, 1] : [0]) { g.globalAlpha *= (e ? 0.5 * L.echo : 1) * (1 - coil * 0.8); g.lineWidth = line * (e ? 0.7 : 1); g.beginPath(); pts.forEach(([px, py], k) => { const q = y + (py - y) * (e ? 0.55 : 1) + e * reach * 0.16 * Math.sin(px / 40 + t * 2); if (!k) g.moveTo(px, q); else if (L.loose > 0.5) { const o = pts[k - 1], oy = y + (o[1] - y) * (e ? 0.55 : 1) + e * reach * 0.16 * Math.sin(o[0] / 40 + t * 2); g.quadraticCurveTo(o[0], oy, (o[0] + px) / 2, (oy + q) / 2); } else g.lineTo(px, q); }); g.stroke(); g.globalAlpha /= (e ? 0.5 * L.echo : 1) * (1 - coil * 0.8); }
  if (coil > 0.015) {   // the spring
    const r = reach * 0.72 * coil, pitch = Math.max(7, reach * 0.3), m = Math.round((w / pitch) * 14); g.globalAlpha *= Math.min(1, coil * 1.6); g.lineWidth = Math.max(1.4, line * 0.9); g.beginPath();
    for (let k = 0; k <= m; k++) { const u = k / m, th = (k / 14) * Math.PI * 2, run = Math.sin(u * 34 - t * 31) * Math.sin(u * 9 + t * 7) * shake, px = x + u * w + Math.sin(th) * r * 0.34 + Math.sin(u * 60 - t * 40) * shake * pitch * 0.6 * Math.sin(Math.PI * u), py = y - Math.cos(th) * r + run * reach * 0.34; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); g.globalAlpha /= Math.min(1, coil * 1.6);
  }
}
const drawn = (i, st) => WAVES[song][PARTS[i].name][st], called = (i, st) => WORDS[song][PARTS[i].name][st];

// The pale disc: the place in the loop. When nothing plays it rests behind the man's head, as on the cover.
function disc(g, x, y, r, level) { g.fillStyle = C.disc; g.beginPath(); for (let k = 0; k <= 60; k++) { const a = (k / 60) * Math.PI * 2, q = r * (1 + 0.05 * level) * (1 + (rough(k / 3, 90) - 0.5) * 0.035 * Math.min(1, k / 4, (60 - k) / 4)); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); g.save(); g.clip(); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1; const s = r / 2.6; for (let k = -3; k < 4; k++) { const yy = Math.round((y + k * s) / s) * s; g.beginPath(); g.moveTo(x - r, yy); g.lineTo(x + r, yy); g.stroke(); } g.restore(); }
// Seen from behind: white hair, black suit, a tin of paint in one hand and the brush in the other.
function man(g, x, foot, h, S) {
  const u = h / 100, sway = still.matches ? 0 : Math.sin(S.now * 0.9) * 0.5; g.save(); g.translate(x, foot); g.scale(u, u); g.lineJoin = g.lineCap = "round";
  g.fillStyle = "rgba(10,10,12,.5)"; g.beginPath(); g.ellipse(-19, 0.6, 23, 1.5, 0, 0, 7); g.fill();
  const suit = "#0b0c0f", fill = (c, p) => { g.fillStyle = c; g.fill(new Path2D(p)); };
  fill(suit, "M-7.6 -47 L-6.6 -2 L-0.7 -2 L0 -40 L0.9 -2 L6.8 -2 L7.8 -47Z"); fill("#050506", "M-7.6 -2.4 L-0.6 -2.4 L-0.6 0 L-8.6 0Z M0.8 -2.4 L7.6 -2.4 L8.6 0 L0.8 0Z");
  g.translate(sway * 0.3, 0); fill(suit, "M-3.4 -86 C-8 -84.6 -12.2 -83 -12.8 -79 L-15 -57 L-15.4 -46 L-11.4 -45.4 L-9.6 -58 L-9.4 -41 L9.6 -41 L9.8 -58 L11.6 -45.4 L15.6 -46 L15 -57 L12.8 -79 C12.2 -83 8 -84.6 3.4 -86Z");
  g.strokeStyle = "#24262c"; g.lineWidth = 0.6; g.stroke(new Path2D("M0 -84 L0 -43 M0 -50 L0 -41 M-9.6 -60 L-9.9 -74 M9.8 -60 L10 -74")); fill("#e9e6df", "M-3.3 -87.2 L3.3 -87.2 L3.8 -85.2 L-3.8 -85.2Z M-15.4 -46.6 L-11.5 -46 L-11.6 -44.8 L-15.4 -45.4Z M15.6 -46.6 L11.7 -46 L11.8 -44.8 L15.6 -45.4Z");
  fill("#c99f86", "M-2.7 -90 L2.7 -90 L3 -86.8 L-3 -86.8Z M-15.2 -45.4 L-11.8 -44.9 L-12.2 -41.6 L-14.6 -41.4Z M15.4 -45.4 L12 -44.9 L12.4 -41.6 L14.8 -41.4Z M-5 -94.6 L-4 -94.6 L-4 -91.8 L-4.8 -92Z M5 -94.6 L4 -94.6 L4 -91.8 L4.8 -92Z"); fill("#efede8", "M-4.6 -93 C-5.6 -101.6 5.6 -101.6 4.6 -93 C4.2 -89.6 2.6 -88.4 0 -88.4 C-2.6 -88.4 -4.2 -89.6 -4.6 -93Z");
  g.strokeStyle = "#c8c5be"; g.lineWidth = 0.4; g.stroke(new Path2D("M-2.6 -98 C-3.4 -95 -3 -92 -2.2 -89.6 M0.4 -99 C0 -95 0.4 -92 0.4 -89 M3 -97.4 C3.4 -95 3 -92 2.2 -89.8"));
  g.strokeStyle = "#8d9095"; g.lineWidth = 0.7; g.beginPath(); g.arc(-13.4, -36.6, 4.4, Math.PI, 0); g.stroke(); fill("#d5d7da", "M-17.9 -36.8 L-8.9 -36.8 L-9.3 -26 L-17.5 -26Z"); fill("#15171c", "M-17.9 -36.8 L-8.9 -36.8 L-9 -34.6 L-10.6 -34.4 L-11 -31 L-12 -34.4 L-15 -34.6 L-15.6 -32.4 L-16.2 -34.6 L-17.8 -34.8Z"); g.strokeStyle = "#b89a6a"; g.lineWidth = 1; g.stroke(new Path2D("M13.6 -42 L15.6 -36.4")); fill("#e8e6e0", "M14.8 -37 L17 -37.4 L18 -33.4 L15.6 -33Z"); g.restore();
}

// ---------- the whole thing ----------
let sheet = null;   // where the writing is drawn before its holes are cut
function drawWall(g, W, H, S, d) {
  const P = plan(W, H), small = S.small, size = clamp(P.row / 62, small ? 0.8 : 1.5, 3.4); sky(g, P, S); g.drawImage(bare(W, H, d), 0, 0, W, H);
  if (!sheet) sheet = canvas(1, 1); const over = small ? canvas(W * d, H * d) : sheet; if (over.width !== Math.round(W * d) || over.height !== Math.round(H * d)) { over.width = Math.round(W * d); over.height = Math.round(H * d); } const o = over.getContext("2d");
  const looks = PARTS.map((_, i) => look(S.pos[i])), paint = PARTS.map((_, i) => patch(P, i, looks[i].cover)), all = new Path2D(); paint.forEach((p) => all.addPath(p)); const mh = P.wall * 0.36, foot = P.base + (H - P.base - P.kerb) * 0.55, hx = W / 2, hy = foot - mh * 0.93, away = S.away;
  g.save(); g.beginPath(); g.rect(0, P.top, W, P.wall); g.clip(); g.globalAlpha = 0.94; g.fillStyle = C.paint; for (const p of paint) g.fill(p); g.globalAlpha = 1;
  g.save(); g.clip(all); g.fillStyle = "rgba(160,170,190,.05)"; for (let k = 0; k < 26; k++) { const x = hash(k, 81) * W, y = P.top + hash(k, 82) * P.wall; g.fillRect(x, y, 30 + hash(k, 83) * W * 0.12, 3 + hash(k, 84) * 9); } g.restore();                 // the roller's marks
  looks.forEach((L, i) => { if (L.soot > 0.02 && !small) for (let k = 0; k < 4; k++) { const x = (0.12 + k * 0.25 + hash(k, i, 7) * 0.1) * W, y = P.top + (i + 0.9) * P.row, r = P.row * (0.5 + hash(k, i) * 0.4), f = still.matches ? 0.7 : 0.6 + 0.4 * rough(S.now * 5 + k * 9, i), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(226,84,30,${0.34 * L.soot * f * (0.5 + 0.8 * S.hit[i])})`); q.addColorStop(1, "rgba(226,84,30,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } });
  const dx = mix(hx, S.x0 + (S.t / S.long) * S.w, away), dy = mix(hy, P.top + P.wall * 0.5, away); disc(g, dx, S.compact ? P.top + P.row * 0.175 : dy, S.compact ? P.row * 0.13 : mix(mh * 0.25, P.wall * 0.13, away), S.live ? Math.max(...S.hit) : 0);
  const write = (bareWall) => {
    o.setTransform(d, 0, 0, d, 0, 0); o.clearRect(0, 0, W, H);
    PARTS.forEach((_, i) => {
      const L = looks[i], top = P.top + i * P.row, [a, b, f] = between(S.pos[i]), one = called(i, a), two = called(i, b), turn = one === two ? 1 : f < 0.5 ? clamp(1 - f * 2.4, 0, 1) : clamp((f - 0.5) * 2.4, 0, 1), text = f < 0.5 ? one : two, slim = S.compact, pad = small ? W * 0.06 : clamp(W * 0.03, 12, 40), wide = W - pad * 2 - (small || slim ? 0 : COLUMN - 12);
      o.save(); o.beginPath(); o.rect(0, i ? top - 2 : 0, W, P.row + (i ? 4 : top + 2)); o.clip(); o.globalAlpha = S.heard[i] ? 1 : 0.28; o.strokeStyle = o.fillStyle = shade(bareWall ? ONWALL : ONDARK, S.pos[i]);
      if (small) word(o, text, pad, top + P.row * 0.2, wide, P.row * 0.6, L, size, S, i, 1); else { word(o, text, pad, top + P.row * (slim ? 0.08 : 0.11), wide, P.row * (slim ? 0.24 : 0.47), L, size * (slim ? 0.7 : 1), S, i, turn); S.x0 = pad; S.w = wide; if (!slim) { sound(o, S, i, pad, top + P.row * 0.79, wide, P.row * 0.165, L, size, false); if (S.back[i] !== null && S.live) { const x = pad + (mod(2 * S.back[i] - S.t, S.long) / S.long) * wide; o.lineWidth = 2.4; o.beginPath(); o.arc(x, top + P.row * 0.79, P.row * 0.1, 0, 7); o.stroke(); } } }
      o.restore();
    });
    o.globalCompositeOperation = "destination-out"; o.fillStyle = o.createPattern(holes(), "repeat"); o.fillRect(0, 0, W, H); o.globalCompositeOperation = "source-over"; g.drawImage(over, 0, 0, W, H);
  };
  const open = new Path2D(); open.rect(0, 0, W, H); if (looks.some((L) => L.cover < 0.999)) { g.save(); const out = new Path2D(open); out.addPath(all); g.clip(out, "evenodd"); write(true); g.restore(); } g.save(); g.clip(all); write(false); g.restore();
  g.restore(); if (!small && !S.compact) man(g, hx, foot, mh, S);
}
// A line in the same hand, for the title on the road.
function sign(c, text, colour) { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; c.width = Math.round(w * d); c.height = Math.round(h * d); const g = c.getContext("2d"); g.scale(d, d); g.strokeStyle = g.fillStyle = colour; const parts = text.split(" "), of = (t) => [...t].reduce((a, ch) => a + HAND[ch].wide, 0), sum = parts.reduce((a, t) => a + of(t) + (t.length - 1) * 0.3, 0) + (parts.length - 1) * 1.1, u = (w - 6) / sum; let x = 3; const none = { wet: [0], hit: [0], now: 0 }; for (const t of parts) { const wide = (of(t) + (t.length - 1) * 0.3) * u; let at = x; for (const [n, ch] of [...t].entries()) { const q = HAND[ch], cw = q.wide * u; g.lineJoin = g.lineCap = "round"; for (const s of q.strokes) stroke(g, s.map(([a, b]) => [at + a * cw, 3 + (hash(n, 3) - 0.5) * h * 0.06 + b * (h - 7)]), clamp(h / 24, 1.6, 2.6), 0, 0); at += cw + 0.3 * u; } x += wide + 1.1 * u; } g.globalCompositeOperation = "destination-out"; g.fillStyle = g.createPattern(holes(), "repeat"); g.fillRect(0, 0, w, h); }
