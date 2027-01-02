// The wall, made of the album cover's own surfaces (art/, cut and carried on by art.py): the block wall, the black paint, the disc, the man, the path and the kerb.
// It is one fixed, head-on view, as on the cover. The three parts are three rows of the wall. The further a row's style is from western the more of it is painted, stroke by
// stroke, and at "original" it is the cover. What is written on the wall is drawn first as plain lines (marks), and the shader then lets the wall take them:
// chalk catches on the rough of the block, a brush drags its bristles, and a nail goes through the black to the wall underneath.
//   S.pos[i]   where part i stands: -2 western, -1 psych folk, 0 original, 1 psych rock, 2 metal, and anywhere between
//   S.wet[i]   how much of it goes into the spring, 0 to 1    S.ring[i]  how much is still ringing    S.hit[i]  how loud it is now    S.t  seconds into the song, or the loop
const C = { chalk: "#d6d4cb" };
const STYLES = ["western", "psych-folk", "original", "psych-rock", "metal"].map((name) => ({ name, says: name.replace("-", " ") }));   // name: as in takes.json. says: as people read it
const COVER = [0, 0.52, 1, 1, 1], CHALK = "#ff0000", BRUSH = "#00ff00", NAIL = "#0000ff";   // COVER: how much of a row is painted black. The three colours are the shader's three kinds of mark
// what a line is drawn in, by style: on the bare wall, and on the black
const ONWALL = [[0.055, 0.057, 0.068], [0.13, 0.2, 0.42], [0.055, 0.057, 0.068], [0.55, 0.1, 0.075], [0.1, 0.1, 0.11]], ONDARK = [[0.78, 0.78, 0.74], [0.56, 0.68, 0.88], [0.8, 0.8, 0.76], [0.66, 0.13, 0.09], [0.86, 0.87, 0.85]];
const PARTS = ["top", "bass", "drums"].map((name) => ({ name })), N = PARTS.length;
const NAMES = { top: ["top", "guitars", "flute", "strings"], bass: ["bass", "bass", "sitar", "moog"], drums: ["drums", "drums", "drums", "drums"] };   // what the original of each part is called, song by song (from 1)
const hash = (a, b = 0, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, f) => a + (b - a) * f, mod = (n, m) => ((n % m) + m) % m, smooth = (f) => f * f * (3 - 2 * f);
const between = (pos) => { const v = clamp(pos + 2, 0, 4), a = Math.min(3, Math.floor(v)); return [a, a + 1, v - a]; };
const cover = (pos) => { const [a, b, f] = between(pos); return mix(COVER[a], COVER[b], f); };
const rough = (x, seed) => { const i = Math.floor(x), f = smooth(x - i); return mix(hash(i, seed), hash(i + 1, seed), f); };   // slow noise, 0 to 1
const still = matchMedia("(prefers-reduced-motion: reduce)"), COLUMN = 76;   // COLUMN: room on the right for solo, mute and spring

// Where everything is, in the cover's own proportions: the wall is 790 high there and the path and kerb 144.
// slim: while versions are being chosen each row also carries its controls (hold: their height), so where there is little height the wall takes nearly all of it.
function plan(W, H, slim) {
  const tight = slim && H < 560, wall = H * (tight ? 0.9 : 0.775), base = tight ? H * 0.95 : H - (wall * 144) / 790, top = base - wall, row = wall / N;
  return { W, H, top, base, wall, row, hold: Math.max(row * 0.65, Math.min(80, row * 0.8)) };
}

// ---------- marks: everything drawn by hand, as lines ----------
const line = (g, pts) => { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
// One stroke in the way of one style. size: the height of the letter it belongs to, or of the wave. seed: so that each is unlike the next, and stays as it is
function stroke(g, pts, st, size, seed, t, hit) {
  if (pts.length < 2) return; const fine = Math.max(1.3, size * 0.03), off = (a, w) => pts.map(([x, y], k) => [x + (rough(k / 5, seed + a) - 0.5) * w, y + (rough(k / 5, seed + a + 40) - 0.5) * w]), a0 = g.globalAlpha; g.lineCap = g.lineJoin = "round";
  if (st === 0) { g.strokeStyle = CHALK; g.lineWidth = fine * 1.25; line(g, pts); g.lineWidth = fine * 0.9; line(g, off(1, fine)); }                                    // a thin brush, dipped in the black
  if (st === 1) { g.strokeStyle = CHALK; g.lineWidth = fine; line(g, pts); for (let e = 1; e < 5; e++) { g.globalAlpha = a0 * (0.8 - e * 0.13); g.lineWidth = fine * 0.75; const w = size * 0.036 * Math.ceil(e / 2) * (e % 2 ? 1 : -1) * (1 + hit * 0.7); line(g, pts.map(([x, y], k) => [x + w + Math.sin(k / 6 + t * 1.3 + e * 0.5) * w * 0.45, y + Math.sin(k / 8 + t + e) * w * 0.3])); } }   // coloured chalk, gone round and round
  if (st === 2) { g.strokeStyle = CHALK; g.globalAlpha = a0 * 0.86; g.lineWidth = fine * 1.05; line(g, pts); g.globalAlpha = a0 * 0.35; g.lineWidth = fine * 2; line(g, off(2, fine * 0.7)); }              // chalk, as on the road
  if (st === 3) {   // a wide brush, running dry towards the end of each stroke
    const w = size * 0.17, n = 15; g.strokeStyle = BRUSH; g.lineCap = "butt"; for (let b = 0; b < n; b++) { const u = (b / (n - 1) - 0.5) * w, ends = 1 - 0.4 * hash(b, seed) ** 2, q = pts.slice(Math.floor(hash(b, seed, 3) * 2), Math.max(2, Math.ceil(pts.length * ends))); g.lineWidth = (w / n) * (1.1 + hash(b, seed, 2) * 0.9); g.globalAlpha = a0 * (0.62 + 0.38 * hash(b, seed, 5)); line(g, q.map(([x, y], k) => { const [p, r] = [q[Math.max(0, k - 1)], q[Math.min(q.length - 1, k + 1)]], dx = r[0] - p[0], dy = r[1] - p[1], l = Math.hypot(dx, dy) || 1; return [x - (dy / l) * u, y + (dx / l) * u * 0.8]; })); }
    if (hash(seed, 7) > 0.72) { const [x, y] = pts[Math.floor(pts.length * (0.25 + 0.6 * hash(seed, 8)))], len = size * (0.2 + 0.5 * hash(seed, 9)); g.lineCap = "round"; g.globalAlpha = a0 * 0.95; g.lineWidth = Math.max(1, size * 0.022); line(g, [[x, y], [x + 0.4, y + w * 0.4 + len]]); g.lineWidth *= 1.6; line(g, [[x + 0.4, y + w * 0.4 + len - 1], [x + 0.4, y + w * 0.4 + len]]); }   // a run of paint
  }
  if (st === 4) { g.strokeStyle = NAIL; const m = 7; for (let e = 0; e < m; e++) { const q = off(e * 3 + 5, size * 0.085), [a, b] = [q[0], q[1]], [y, z] = [q.at(-1), q.at(-2)], far = size * 0.16 * hash(e, seed), out = (p, r) => { const l = Math.hypot(p[0] - r[0], p[1] - r[1]) || 1; return [p[0] + ((p[0] - r[0]) / l) * far, p[1] + ((p[1] - r[1]) / l) * far]; }; g.globalAlpha = a0 * (0.5 + 0.5 * hash(e, seed, 4)); g.lineWidth = Math.max(0.8, size * (0.007 + 0.016 * hash(e, seed, 6))); g.lineCap = "butt"; line(g, [out(a, b), ...q.filter((_, k) => k % 4 === 0 || k === q.length - 1), out(y, z)]); } }   // scratched through with a nail, over and over
  g.globalAlpha = a0;
}
// A word from the left, spread along the row as the title is along the road, and written as far as `done` (0 to 1).
function word(g, text, x, y, w, h, st, S, i, done, man) {   // man: from where to where he stands in the way, or null. The letters go round him
  const set = [...text].map((ch) => HAND[ch]).filter(Boolean); if (!set.length) return; const sum = set.reduce((a, q) => a + q.wide, 0), many = set.length - 1, t = still.matches ? 0 : S.now; let size = Math.min(h, w / (sum + many * 0.2)), gap = many ? clamp((w - sum * size) / many, 0, size * 0.8) : 0, spots;
  for (let k = 0; k < 40; k++) { let at = x; spots = set.map((q) => { if (man && at + q.wide * size > man[0] && at < man[1]) at = man[1]; const o = at; at += q.wide * size + gap; return o; }); if (at - gap <= x + w + 1) break; if (gap > size * 0.22) gap *= 0.9; else { size *= 0.95; gap *= 0.95; } } y += (h - size) / 2;
  set.forEach((q, n) => {
    const at = spots[n], share = clamp(done * set.length - n * 0.82, 0, 1), up = (hash(n, i, 4) - 0.5) * size * 0.07, tall = 1 + (hash(n, i, 6) - 0.5) * 0.08, shake = S.wet[i] * Math.sin(t * 23 + n * 1.7) * size * 0.022;
    q.strokes.forEach((s, k) => stroke(g, s.filter((p) => p[2] <= share).map(([u, v]) => [at + u * size, y + up + v * size * tall + shake * Math.sin(v * 9 + t * 30)]), st, size, n * 13 + k * 5 + i * 71, t, S.hit[i]));
  });
}
// The part's sound along the row, the whole song (or loop) from left to right, as strokes made one at a time by hand, like a count kept on a wall: tall where it is loud.
// Sent into the spring, they lean over and join up into one.
const SPACE = [7, 7.5, 7, 12, 5.5], tallies = new Map();
function heights(i, st, n) {   // how tall each of n strokes is, 0 to 1: the loudest moment in its stretch, against the quietest and loudest of the loop
  const key = [song, i, st, n].join(), W = drawn(i, st), had = tallies.get(key); if (had && had.W === W) return had.v; if (tallies.size > 90) tallies.clear();
  const top = Array.from({ length: n }, (_, k) => { const a = Math.floor((k / n) * 480), b = Math.max(a + 1, Math.floor(((k + 1) / n) * 480)); let m = 0; for (let j = a; j < b; j++) m = Math.max(m, W[j][0]); return m; }), sorted = [...top].sort((a, b) => a - b), lo = sorted[Math.floor(n * 0.08)] * 0.85, hi = sorted[Math.floor(n * 0.97)], v = top.map((m) => clamp((m - lo) / (hi - lo + 4), 0, 1.12)); tallies.set(key, { W, v }); return v;
}
function sound(g, S, i, x, y, w, reach, st) {
  const [a, b, f] = between(S.pos[i]), n = Math.round(clamp(w / SPACE[st], 14, 260)), A = heights(i, a, n), B = heights(i, b, n), coil = smooth(clamp(Math.max(S.wet[i], S.ring[i] * 0.45), 0, 1)), t = still.matches ? 0 : S.now, shake = Math.max(S.wet[i] * 0.4, S.ring[i]), size = reach * 2.2, fine = Math.max(1.25, size * 0.03), a0 = g.globalAlpha, step = w / n;
  g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = st === 3 ? BRUSH : st === 4 ? NAIL : CHALK;
  if (coil < 0.985) for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n, near = S.live ? Math.exp(-(((u - S.t / S.long) * w) ** 2) / (2 * (reach * 0.9) ** 2)) : 0, v = 0.07 + 0.93 * mix(A[k], B[k], f) ** 1.15, h = reach * v * (1 + 0.35 * near * S.hit[i]) * (0.93 + 0.14 * hash(k, i, 8)), cx = x + u * w + (hash(k, i, 2) - 0.5) * step * 0.45, cy = y + (hash(k, i, 3) - 0.5) * reach * 0.13, lean = (0.09 + (hash(k, i, 4) - 0.5) * 0.12) * h + coil * step * 1.6, bow = (hash(k, i, 5) - 0.5) * 0.12 * h, pts = [[cx + lean, cy - h], [cx + lean * 0.45 + bow, cy - h * 0.3], [cx - lean * 0.4 + bow * 0.8, cy + h * 0.4], [cx - lean, cy + h * (0.9 + 0.2 * hash(k, i, 6))]];
    g.globalAlpha = a0 * (1 - coil * 0.9) * (0.72 + 0.28 * hash(k, i, 7));
    if (st === 3) { const m = 6, wide = Math.max(4, step * 0.5) * (0.8 + 0.4 * hash(k, i)); for (let e = 0; e < m; e++) { g.lineCap = "butt"; g.lineWidth = (wide / m) * 1.45; const o = (e / (m - 1) - 0.5) * wide, p = pts.map(([px, py]) => [px + o, py]); p[3] = [p[3][0], p[3][1] - h * 0.5 * hash(e, k) ** 2]; p[0] = [p[0][0], p[0][1] + h * 0.12 * hash(e, k, 1)]; line(g, p); } }
    else if (st === 4) for (let e = 0; e < 3; e++) { g.lineWidth = fine * (0.35 + 0.5 * hash(e, k)); const o = (hash(e, k, 1) - 0.5) * step * 1.3, q = (hash(e, k, 2) - 0.5) * step * 1.6; line(g, [[pts[0][0] + o, pts[0][1] - h * 0.3 * hash(e, k, 3)], [pts[3][0] + q, pts[3][1] + h * 0.3 * hash(e, k, 4)]]); }
    else { g.lineWidth = fine * (0.85 + 0.35 * hash(k, i, 9)); line(g, pts); if (st === 1) for (let e = 1; e < 3; e++) { g.globalAlpha = a0 * (1 - coil * 0.9) * (0.62 - e * 0.2); line(g, pts.map(([px, py], q) => [px + e * 1.6 + Math.sin(u * 40 + t * 1.5 + e + q) * 1.6, y + (py - y) * (1 + e * 0.16) + Math.sin(u * 22 + t * 1.2) * reach * 0.1 * e])); } }
  }
  if (coil > 0.015) { const r = reach * 0.78 * coil, pitch = Math.max(8, reach * 0.36), m = Math.round((w / pitch) * 14), p = []; for (let k = 0; k <= m; k++) { const u = k / m, th = (k / 14) * Math.PI * 2, run = Math.sin(u * 34 - t * 31) * Math.sin(u * 9 + t * 7) * shake; p.push([x + u * w + (rough(k / 14, i + 90) - 0.5) * pitch * 0.75 + Math.sin(th) * r * (0.26 + 0.2 * rough(k / 11, i + 91)) + Math.sin(u * 60 - t * 40) * shake * pitch * 0.6 * Math.sin(Math.PI * u), y + (rough(k / 30, i + 92) - 0.5) * r * 0.16 - Math.cos(th) * r * (0.82 + 0.3 * rough(k / 9, i + 93)) + run * reach * 0.34]); } g.globalAlpha = a0 * Math.min(1, coil * 1.6); g.lineWidth = Math.max(1.4, size * (st === 3 ? 0.06 : 0.032)); line(g, p); }
  g.globalAlpha = a0;
}
const drawn = (i, st) => WAVES[form][song][PARTS[i].name][st], called = (i, st) => WORDS[form][song][PARTS[i].name][st];
function marks(g, P, S) {
  const { W, H } = P; g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "lighter";
  if (S.small) { const st = clamp(Math.round(S.pos[0]) + 2, 0, 4); g.save(); sound(g, { ...S, small: false }, 0, W * 0.04, P.top + P.wall * 0.36, W * 0.92, P.wall * 0.24, st); g.restore(); return; }
  const slim = S.compact, pad = clamp(W * 0.032, 12, 46), wide = W - pad * 2 - (slim ? 0 : COLUMN - 10); S.x0 = pad; S.w = wide; const k = P.wall / 790, him = (a, b) => [W / 2 + (a - 1230) * k - 5, W / 2 + (b - 1230) * k + 5], way = slim ? [null, null, null] : [null, him(1196, 1254), him(1138, 1312)];
  PARTS.forEach((_, i) => {
    const top = P.top + i * P.row, [a, b, f] = between(S.pos[i]), st = f < 0.5 ? a : b, turn = f < 0.5 ? clamp(1 - f * 2.4, 0, 1) : clamp((f - 0.5) * 2.4, 0, 1); g.globalAlpha = S.heard[i] ? 1 : 0.42;
    word(g, called(i, st), pad, top + (slim ? (P.row - P.hold) * 0.2 : P.row * (i ? 0.07 : 0.13)), wide, slim ? (P.row - P.hold) * 0.69 : P.row * 0.5, st, S, i, turn, way[i]);
    if (!slim) { const y = top + P.row * (i === 2 ? 0.755 : 0.79); sound(g, S, i, pad, y, wide, P.row * 0.145, st); if (S.back[i] !== null && S.live) { const x = pad + (around(2 * S.back[i] - S.t) / S.long) * wide; g.strokeStyle = CHALK; g.lineWidth = 2; g.beginPath(); g.arc(x, y, P.row * 0.13, 0.3, 6.4); g.stroke(); } }
  });
}

// ---------- the shader: the wall, the paint, and how the marks take ----------
const FRAG = `precision highp float;
uniform sampler2D bare, black, order, disc, man, shade, ground, sky, tooth, mark; uniform vec2 size; uniform vec3 at, cov, hit, wall0, wall1, wall2, dark0, dark1, dark2, spot; uniform vec4 mood; uniform float dpr;
float back(float v, float n) { float m = mod(v, 2. * n); return m > n ? 2. * n - m : m; }
vec4 cut(sampler2D t, vec2 p, vec4 box) { vec2 u = (p - box.xy) / box.zw; return u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1. ? vec4(0.) : texture2D(t, u); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y); float s = at.z; vec2 w = vec2((p.x - size.x * .5) / s + 1230., (p.y - at.x) / s); float wx = back(w.x, 2460.) / 2460.; vec3 c, n = texture2D(tooth, p / dpr / 400.).rgb; float down = p.y - at.y;
  if (w.y < 0.) {
    vec2 u = vec2(back(w.x - 630. + mood.y, 1200.) / 1200., clamp(1. + w.y / 171., 0., 1.)); c = texture2D(sky, u).rgb; float l = dot(c, vec3(.3, .5, .2)); c = mix(c, vec3(.92, .96, 1.05) * (.10 + .42 * l * l), mood.x);
  } else if (down < 0.) {
    vec2 u = vec2(wx, w.y / 790.); vec3 b = texture2D(bare, u).rgb; vec4 k = texture2D(black, u); float o = texture2D(order, u).r, row = w.y / 790. * 3. + (o - .5) * .16;
    float cv = mix(mix(cov.x, cov.y, smoothstep(.95, 1.05, row)), cov.z, smoothstep(1.95, 2.05, row)), far = abs(p.x - size.x * .5) / (size.x * .5) * .74 + o * .26, wet = smoothstep(-.012, .012, cv * 1.03 - far - .015) * k.a;
    c = mix(mix(b, k.rgb * 1.08, smoothstep(.72, 1., cv)), k.rgb * 1.12, wet); vec4 d = cut(disc, w, vec4(spot.xy - 138. * spot.z, 276. * spot.z, 276. * spot.z)); c = mix(c, d.rgb * (1. + .28 * max(hit.x, max(hit.y, hit.z))), d.a);
    float r = w.y / 790. * 3.; vec3 on = r < 1. ? wall0 : r < 2. ? wall1 : wall2, off = r < 1. ? dark0 : r < 2. ? dark1 : dark2; vec3 m = texture2D(mark, p / size).rgb; float under = max(wet, smoothstep(.72, 1., cv)) * (1. - d.a);
    float chalk = smoothstep(n.r * .62, n.r * .62 + .34, m.r) * mix(.9, .93, under); c = mix(c, mix(on, off, under) * (.9 + .2 * n.b), chalk);
    float brush = smoothstep(n.r * .5, n.r * .5 + .3, m.g); c = mix(c, mix(on, off, under) * (.78 + .4 * n.r), brush * .96);
    float nail = smoothstep(.16 + n.r * .3, .5 + n.r * .3, m.b), lip = smoothstep(.3, .8, texture2D(mark, (p - vec2(1.2, 1.4) * dpr * .7) / size).b); c *= 1. - .45 * lip; c = mix(c, mix(on, off * (.8 + .35 * n.r), under), nail);
  } else {
    vec2 u = vec2(wx, down / s / 144.); c = u.y < 1. ? texture2D(ground, u).rgb : vec3(.29, .295, .31); if (mood.z > .5) c = mix(c, vec3(.03), cut(shade, w - vec2(0., 790.), vec4(965., 14., 325., 30.)).a);
  }
  if (mood.z > .5) { vec4 m = cut(man, w, vec4(1120., 365., 220., 470.)); c = mix(c, m.rgb, m.a); }
  if (w.y >= 0.) c *= mix(1., .74 + .34 * hit.z, mood.x);
  c += (texture2D(tooth, p / dpr / 470. + mood.w).b - .5) * .05; gl_FragColor = vec4(c, 1.);
}`;
const Wall = (() => {
  const FILES = ["bare.webp", "black.webp", "order.webp", "disc.webp", "man.webp", "shadow.webp", "ground.webp", "sky.webp", "tooth.png"], SLOTS = ["bare", "black", "order", "disc", "man", "shade", "ground", "sky", "tooth", "mark"]; let gl = null, at = {}, pics = null, sheet = document.createElement("canvas"), pen = null, canvas = null;
  const loaded = Promise.all(FILES.map((f) => new Promise((ok, no) => { let go = 0; const get = () => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => (++go < 6 ? setTimeout(get, 400 * 2 ** go) : no(new Error(f))); i.src = "art/" + f + (go ? "?" + go : ""); }; get(); })));   // a picture that gets lost on the way is asked for again: without all of them there is no wall
  function set() {
    const make = (kind, src) => { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }, prog = gl.createProgram(); gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }")); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(prog, "a"), 2, gl.FLOAT, false, 0, 0); at = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (o[k] = gl.getUniformLocation(prog, k))) });
    SLOTS.forEach((name, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); const wrap = name === "tooth" ? gl.REPEAT : gl.CLAMP_TO_EDGE; for (const [k, v] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (pics[i]) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pics[i]); gl.uniform1i(at[name], i); }); gl.activeTexture(gl.TEXTURE9);
  }
  // One view of the wall, W by H, in the bottom left of the canvas.
  function draw(W, H, d, S) {
    const P = plan(W, H, S.compact), w = Math.round(W * d), h = Math.round(H * d), k = (P.wall * d) / 790; if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; pen = sheet.getContext("2d"); } pen.setTransform(d, 0, 0, d, 0, 0); marks(pen, P, S);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet); gl.viewport(0, 0, w, h); const mean = S.pos.reduce((a, v) => a + v, 0) / N, ink = (set, i) => { const [a, b, f] = between(S.pos[i]); return set[f < 0.5 ? a : b]; }; gl.uniform2f(at.size, w, h); gl.uniform3f(at.at, P.top * d, P.base * d, k); gl.uniform1f(at.dpr, d);
    gl.uniform3fv(at.cov, S.pos.map(cover)); gl.uniform3fv(at.hit, S.live ? S.hit : [0, 0, 0]); for (let i = 0; i < N; i++) { gl.uniform3fv(at["wall" + i], ink(ONWALL, i)); gl.uniform3fv(at["dark" + i], ink(ONDARK, i)); }
    const x = mix(1223, ((S.x0 + (S.t / S.long) * S.w - W / 2) * d) / k + 1230, S.away), slim = S.compact; gl.uniform3f(at.spot, x, slim ? 47 : mix(383, 395, S.away), slim ? 0.28 : 1); const t = still.matches ? 0 : S.now; gl.uniform4f(at.mood, smooth(clamp((mean - 0.2) / 1.8, 0, 1)), t * 1.6, slim ? 0 : 1, still.matches ? 0 : hash(Math.floor(t * 12)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function render(S) { if (!gl) return; let d = Math.min(2, devicePixelRatio || 1); const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return; d = Math.min(d, Math.sqrt(3.4e6 / (W * H))); const w = Math.round(W * d), h = Math.round(H * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } draw(W, H, d, S); }
  // A small view, for a style's button.
  function tile(c, S) { if (!gl) return; const d = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight, w = Math.round(W * d), h = Math.round(H * d); if (!w || !h || canvas.width < w || canvas.height < h) return; c.width = w; c.height = h; draw(W, H, d, S); c.getContext("2d").drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h); }
  function start(c) { canvas = c; const go = () => { gl = c.getContext("webgl", { alpha: false, antialias: false }); if (!gl) throw new Error("no WebGL"); set(); }; c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; }); c.addEventListener("webglcontextrestored", go); return loaded.then((p) => { pics = p; go(); }); }
  return { start, render, tile };
})();
// The title, on the road under the wall, in the same chalk.
let grit = null;
function sign(c, text, colour) {
  const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; c.width = Math.round(w * d); c.height = Math.round(h * d); const g = c.getContext("2d"); g.scale(d, d); g.strokeStyle = colour; g.lineCap = g.lineJoin = "round"; const set = [...text], sum = set.reduce((a, ch) => a + (HAND[ch] ? HAND[ch].wide : 0.25), 0), size = Math.min(h - 6, (w - 6) / (sum + (set.length - 1) * 0.2)), gap = Math.min(size * 0.3, (w - 6 - sum * size) / (set.length - 1)); let x = 3; g.lineWidth = Math.max(1.4, size * 0.034);
  set.forEach((ch, n) => { const q = HAND[ch]; if (q) for (const s of q.strokes) line(g, s.map(([u, v]) => [x + u * size, 3 + (h - 6 - size) / 2 + (hash(n, 3) - 0.5) * size * 0.05 + v * size])); x += (q ? q.wide : 0.25) * size + gap; });
  if (!grit) { const n = 256; grit = document.createElement("canvas"); grit.width = grit.height = n; const q = grit.getContext("2d"), m = q.createImageData(n, n); for (let i = 0; i < n * n; i++) m.data[i * 4 + 3] = hash(i % n, Math.floor(i / n)) > 0.62 ? 150 * hash(i, 5) : 0; q.putImageData(m, 0, 0); } g.globalCompositeOperation = "destination-out"; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = g.createPattern(grit, "repeat"); g.fillRect(0, 0, c.width, c.height);
}
