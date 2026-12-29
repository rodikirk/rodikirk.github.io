// What the record is made of: the five styles, the three parts, and how a letter is fitted to its block. Drawn by record.js and strings.js.
//   S.pos[i]   where part i stands: -2 hands, -1 band, 0 original, 1 minimal, 2 orchestra, and anywhere between
//   S.lean[i]  how far it is being pulled    S.hit[i]  how hard it was just struck, 0 to 1    S.beat  the time
const C = { ink: "#1a1916", clay: "#b4452e", ochre: "#e8b23a", bush: "#2f5d50", blue: "#2a3fd1", pink: "#f2a7c3", cream: "#faf8f4", sand: "#efdfca" };
const [HANDS, BAND, ORIGINAL, MINIMAL, ORCHESTRA] = [0, 1, 2, 3, 4];
// ground, shape, small type
const STYLES = [
  { name: "hands", g: C.ochre, s: C.clay, t: C.ink }, { name: "band", g: C.clay, s: C.pink, t: C.cream }, { name: "original", g: C.bush, s: C.ochre, t: C.cream },
  { name: "minimal", g: C.blue, s: C.cream, t: C.cream }, { name: "orchestra", g: C.cream, s: C.blue, t: C.ink },
];
const PARTS = ["melody", "synth", "drums"].map((name) => ({ name, bars: 4 }));   // bars: how long the stretch is that its name is spread over. The 808 plays the drums' groove, so it is part of the drums
const hash = (a, b = 0, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, f) => a + (b - a) * f, ease = (f) => f * f * (3 - 2 * f), mod = (n, m) => ((n % m) + m) % m;
for (const p of PARTS) p.beats = p.bars * 4;
// Which of the three songs is on. The music is in 6/8, two beats to a bar and three eighth notes to a beat. A beat here is that dotted quarter, 140 or 150
// a minute. In a 6/8 session with plain eighths the tempo would read 210 or 225 (Live's quarter notes). The recordings do not change, only the counting.
let song = 0, SEC = 0, EIGHTH = 0;   // seconds in a beat and in an eighth
function tune(n) { song = n; SEC = 60 / SONGS[n].bpm; EIGHTH = SEC / 3; for (const p of PARTS) { p.all = SONGS[n].hits[p.name]; p.hits = p.all.filter((h) => h[0] < p.beats); p.by = {}; } }
tune(0);
// A part that is not being heard is drawn faint: its shape is most of the way to its ground.
const faint = (s) => { const n = (c, k) => parseInt(c.slice(1 + k * 2, 3 + k * 2), 16); return `rgb(${[0, 1, 2].map((k) => Math.round(mix(n(s.g, k), n(s.s, k), 0.25)))})`; };
const between = (pos) => { const v = clamp(pos + 2, 0, 4), a = Math.min(3, Math.floor(v)); return [a, a + 1, v - a]; };
const box = (q) => { let a = 1e9, b = -1e9; for (const [, v] of q) for (let i = 0; i < v.length; i += 2) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); } return [a, b]; };
// The outline of a capital at any width: between the narrowest and the widest cut of Archivo, so stems stay stems.
function capital(ch, heavy, ratio) {
  const A = TYPE[heavy ? "n9" : "n3"][ch].p, B = TYPE[heavy ? "w9" : "w3"][ch].p, [a0, a1] = box(A), [b0, b1] = box(B), want = ratio * TYPE.cap, f = clamp((want - (a1 - a0)) / (b1 - b0 - a1 + a0), -0.12, 1.25);
  return A.map(([o, v], i) => [o, v.map((n, j) => mix(n, B[i][1][j], f))]);
}
