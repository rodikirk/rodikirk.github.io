// null: copy their beat by ear, then null-test it: theirs minus yours. What you hear is what's wrong. Silence is the win.
import { machine, doors, el, steps, svg, pick, shuffled, fmt, byKey } from "../shared/machine.js";
import { CLUB, BOX, SKIN, ORGAN, BELL, HARP, GLASS, DUSTY, DUB, NYLON, MARIMBA, KEYS, FINGER, REESE, own, room, dress, chord } from "../shared/sound.js";

const NULLS = 3, X = (t) => [...t.replace(/[| ]/g, "")].map((c) => c !== ".");
// Lanes are hat, snare, kick. sn/hn: the kit's note for that lane. Every style has its own kit, bass and chord, so each day sounds like a different record.
const SUB = own("sub", "bass", { type: "synth", gain: -7, voices: 1, synth: { saw: 0, sine: 1, tri: 0.25, filter: "ladder", cut: 420, res: 0.05, fenv: 0.8, fd: 0.12, fs: 0.1, key: 0.3, drive: 0.45, a: 0.004, d: 0.5, s: 0.8, r: 0.06, mono: true, glide: 0.03, drift: 0, vel: 0.5, level: 0.5 } });
const BASS = { "fm-bass": 0.5, "g-sub": 0.75, "moog-bass": 0.5, "bass-808": 0.6, "g-reese": 0.6, "g-finger": 0.95 };
const CHORD = { "g-organ": { level: 0.4, chorus: 1, sends: { reverb: 0.18, delay: 0.14 } }, "string-ensemble": { level: 0.34, chorus: 4, lp: 5200, sends: { reverb: 0.3 } }, "g-bell": { level: 0.42, sends: { reverb: 0.4, delay: 0.2 } }, "g-harp": { level: 0.6, sends: { reverb: 0.34, delay: 0.24 } }, "g-glass": { level: 0.5, chorus: 1, sends: { reverb: 0.4 } }, "g-dusty": { level: 0.45, chorus: 1, lp: 3400, drive: 0.25, sends: { room: 0.12, reverb: 0.12, delay: 0.08 }, fx: { lofi: { mix: 0.9, rate: 17000, bits: 9, smooth: 0.6, hiss: 0.12, dust: 0.12 } } }, "g-dub": { level: 0.5, chorus: 1, sends: { delay: 0.42, reverb: 0.26 } }, "g-nylon": { level: 0.6, lp: 4200, sends: { room: 0.25, reverb: 0.12 } }, "g-marimba": { level: 0.6, sends: { room: 0.25, reverb: 0.14 } }, "g-keys": { level: 0.42, chorus: 1, sends: { reverb: 0.16, delay: 0.14 } }, clav: { level: 0.3, drive: 0.25, sends: { room: 0.14, delay: 0.06 } } };
const DRUMS = { "fd-kit": { level: 1, grit: [30000, 12], drive: 0.28 }, "boom-bap-kit": { level: 0.85, grit: [26040, 12], drive: 0.32 }, "g-skin": { level: 1, drive: 0.08 }, "g-box": { level: 0.85, drive: 0.15 }, "g-club": { level: 0.85, drive: 0.2 } };
export const PATTERNS = [
  { name: "house", kit: "g-club", bass: "fm-bass", keys: ["g-organ", "...x ..x. ...x ....", [0, 3, 7, 10]], bpm: 124, sn: 39, hn: 46, h: "..x. ..x. ..x. ..x.", s: ".... x... .... x...", k: "x... x... x... x..." },
  { name: "2-step garage", kit: "g-club", bass: "g-sub", keys: ["g-organ", "..x. ..x. ...x ....", [0, 3, 7, 14]], bpm: 132, swing: 0.58, sn: 38, hn: 42, h: "..x. ..xx ..x. ..x.", s: ".... x... .... x...", k: "x... .... ..x. ...." },
  { name: "electro", kit: "g-box", bass: "moog-bass", keys: ["string-ensemble", "x... .... .... ....", [0, 7, 12, 15]], bpm: 126, sn: 38, hn: 42, h: "x.x. x.x. x.x. x.x.", s: ".... x... .... x...", k: "x..x ..x. ..x. ...." },
  { name: "jersey club", kit: "g-box", bass: "bass-808", keys: ["g-bell", "x..x ..x. x... ..x.", [12, 15, 19]], bpm: 136, sn: 39, hn: 42, h: "x.x. x.x. x.x. x.x.", s: ".... x... .... x...", k: "x... x... x..x ..x." },
  { name: "dembow", kit: "g-box", bass: "bass-808", keys: ["g-harp", "x... ..x. .... x...", [12, 19]], bpm: 96, sn: 38, hn: 42, h: "x.x. x.x. x.x. x.x.", s: "...x ..x. ...x ..x.", k: "x... x... x... x..." },
  { name: "the Amen break, first bar", kit: "fd-kit", bass: "g-reese", keys: ["g-glass", "x... .... .... ....", [0, 7, 14, 15]], bpm: 136, sn: 38, hn: 42, h: "x.x. x.x. x.x. x.x.", s: ".... x..x .x.. x..x", k: "x.x. .... ..xx ...." },
  { name: "boom bap", kit: "boom-bap-kit", bass: "g-finger", keys: ["g-dusty", "x... .... ..x. ....", [3, 10, 14, 17]], bpm: 90, swing: 0.6, sn: 38, hn: 42, h: "x.x. x.x. x.x. x.x.", s: ".... x... .... x...", k: "x..x ...x ..x. ...." },
  { name: "half-step", kit: "g-box", bass: "g-reese", keys: ["g-dub", "...x .... .... ....", [0, 3, 7, 14]], bpm: 140, sn: 38, hn: 42, h: "x... x.x. ..x. x.xx", s: ".... .... x... ....", k: "x... ..x. .... ...." },
  { name: "son clave, 3-2", kit: "g-skin", bass: "g-finger", keys: ["g-nylon", "..x. ..x. ..x. ..x.", [0, 3, 7]], bpm: 104, sn: 37, hn: 70, h: "x.xx x.xx x.xx x.xx", s: "x..x ..x. ..x. x...", k: "x... .... x... ...." },
  { name: "rumba clave, 3-2", kit: "g-skin", bass: "g-finger", keys: ["g-marimba", "x..x ..x. x..x ..x.", [0, 7]], bpm: 104, sn: 37, hn: 70, h: "x.xx x.xx x.xx x.xx", s: "x..x ...x ..x. x...", k: "x... .... x... ...." },
  { name: "bossa clave", kit: "g-skin", bass: "g-finger", keys: ["g-nylon", "x... x..x .... x...", [3, 7, 10, 14]], bpm: 126, sn: 37, hn: 42, h: "x.x. x.x. x.x. x.x.", s: "x..x ..x. ..x. .x..", k: "x..x x..x x..x x..x" },
  { name: "footwork", kit: "g-box", bass: "bass-808", keys: ["g-keys", "x..x ..x. .... ....", [3, 7, 10, 14]], bpm: 160, sn: 39, hn: 46, h: "..x. ..x. ..x. ..x.", s: ".... .... .... x...", k: "x..x ..x. x..x ..x." },
  { name: "techno", kit: "g-club", bass: "g-sub", keys: ["g-dub", "..x. .... .... ....", [0, 3, 7, 10]], bpm: 134, sn: 37, hn: 42, h: "..x. ..x. ..x. ..x.", s: "...x ..x. ...x .x..", k: "x... x... x... x..." },
  { name: "disco", kit: "fd-kit", bass: "moog-bass", keys: ["clav", "..xx ..x. ..xx ..x.", [3, 7, 10]], bpm: 118, sn: 38, hn: 46, h: "..x. ..x. ..x. ..x.", s: ".... x... .... x...", k: "x... x... x... x..x" },
];
const LANES = [["h", "hat"], ["s", "snare"], ["k", "kick"]];

machine({
  id: "null", load: [CLUB, BOX, SKIN, "boom-bap-kit", "fd-kit", SUB, FINGER, REESE, "fm-bass", "moog-bass", "bass-808", ORGAN, BELL, HARP, GLASS, DUSTY, DUB, NYLON, MARIMBA, KEYS, "string-ensemble", "clav"], strips: 5,
  start(m) {
    const { rk, rnd, stage } = m, p = pick(rnd, PATTERNS), theirs = {}, yours = {}, cells = { h: [], s: [], k: [] };
    for (const [l] of LANES) { theirs[l] = X(p[l]); yours[l] = new Array(16).fill(false); }
    // A hat or two is moved so that knowing the style is a head start, not the answer.
    const spare = shuffled(rnd, [1, 3, 5, 7, 9, 11, 13, 15].filter((i) => !theirs.h[i] && !theirs.s[i])), moved = Math.min(spare.length, 1 + (rnd() < 0.5 ? 1 : 0)); for (let i = 0; i < moved; i++) theirs.h[spare[i]] = true;
    const vel = (l, s) => (l === "k" ? 0.86 : l === "s" ? 0.8 : s % 4 === 0 ? 0.78 : 0.66), pitch = { k: 36, s: p.sn, h: p.hn };
    const root = 31 + Math.floor(rnd() * 6), bass = theirs.k.map((on, i) => on && i % 8 !== 4);
    let used = 0, mode = "theirs", solo = null, want = false, over = false, left = 0; const lefts = [];
    room(rk, p.bpm, { delay: { feedback: 0.4, tone: 2200 }, reverb: { size: 1, decay: p.kit === "g-skin" ? 1.2 : 2 }, room: { size: 0.8, decay: 0.55 } });
    // The plate and the echo are shut while the null plays: what is left of the last bar would sound like something left over.
    // All three drum strips are dressed exactly alike, or the null would not be a null.
    for (const i of [0, 1, 2]) dress(rk, i, p.kit, { lift: 0.4, sends: { room: p.kit === "g-skin" ? 0.2 : 0.1, reverb: 0.03 }, ...DRUMS[p.kit] });
    const [keys, hits, ups] = p.keys, plays = X(hits); dress(rk, 3, p.bass, { level: BASS[p.bass] * 0.85, drive: 0.2, lift: 1 }); dress(rk, 4, keys, { pan: -0.14, ...CHORD[keys] }).gain(CHORD[keys].level * 1.3);
    const hear = (v) => { mode = v; mix(); };
    const mix = (when) => { rk.strip(0).mute(mode !== "theirs", when); rk.strip(1).mute(mode !== "yours", when); rk.strip(2).mute(mode !== "null", when); for (const i of [3, 4]) rk.strip(i).mute(mode === "null", when); };
    const which = doors("which beat you hear", [["theirs", "theirs"], ["yours", "yours"]], hear);
    const grid = el("div", { class: "null-grid" });
    for (const [l, name] of LANES) {
      const alone = el("button", { type: "button", class: "null-lane rk-control", "aria-pressed": "false", "aria-label": name + " on its own", onclick: () => { solo = solo === l ? null : l; for (const b of grid.querySelectorAll(".null-lane")) b.setAttribute("aria-pressed", b === alone && solo === l); } }, name);
      grid.append(el("div", { class: "null-row" }, alone, steps(16, (i) => {
        const b = el("button", { type: "button", class: "smm-step", "aria-pressed": "false", "aria-label": name + " step " + (i + 1), "data-at": l + i, onclick: (e) => { if (byKey(e)) put(l, i, !yours[l][i]); } }); cells[l].push(b); return b;
      })));
    }
    function put(l, i, on) {
      if (over || mode === "null" || yours[l][i] === on) return; yours[l][i] = on; cells[l][i].setAttribute("aria-pressed", on);
      if (on && mode === "theirs") rk.note({ strip: 0, pitch: pitch[l], velocity: vel(l, i) * 0.8 });
    }
    // Press a step, or draw along a lane: the first step you touch says whether you are filling or clearing.
    let brush = null; const at = (e) => { const c = document.elementFromPoint(e.clientX, e.clientY), w = c && c.dataset && c.dataset.at; return w ? [w[0], +w.slice(1)] : null; };
    grid.addEventListener("pointerdown", (e) => { const c = at(e); if (!c) return; brush = { l: c[0], on: !yours[c[0]][c[1]] }; put(...c, brush.on); });
    grid.addEventListener("pointermove", (e) => { if (!brush) return; const c = at(e); if (c && c[0] === brush.l) put(...c, brush.on); });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) grid.addEventListener(ev, () => { brush = null; });
    stage.append(which.el, grid);
    const wrong = () => LANES.reduce((n, [l]) => n + theirs[l].filter((v, i) => v !== yours[l][i]).length, 0);
    let nullFrom = -1;
    const clock = m.clock({ bpm: p.bpm, on: (s, t, bar) => {
      if (s === 0 && want) { want = false; nullFrom = bar; left = wrong(); mode = "null"; mix(t); rk.master.reverb({ level: 0 }, t).delay({ level: 0 }, t); m.at(t, () => m.say(left === 0 ? "" : "What's left.")); }
      if (s === 0 && nullFrom >= 0 && bar === nullFrom + 2) { nullFrom = -1; mode = left === 0 ? "theirs" : "yours"; mix(t); rk.master.reverb({ level: 1 }, t).delay({ level: 1 }, t); m.at(t, () => judged()); }
      const at = t + (s % 2 ? ((p.swing || 0.5) * 2 - 1) * 15 / p.bpm : 0);
      for (const [l] of LANES) {
        const note = (strip) => rk.note({ strip, pitch: pitch[l], velocity: vel(l, s), when: at });
        if (theirs[l][s] !== yours[l][s]) note(2);
        if (solo && solo !== l) continue;
        if (theirs[l][s]) note(0); if (yours[l][s]) note(1);
      }
      if (bass[s] && !solo) rk.note({ strip: 3, pitch: root + (s > 8 && s % 2 ? 12 : 0), velocity: s % 4 ? 0.66 : 0.8, duration: p.bass === "bass-808" || p.bass === "g-reese" ? 0.34 : p.bass === "g-finger" ? 0.4 : 0.15, when: at });
      if (plays[s] && !solo) chord(rk, 4, root + 24 + (bar % 4 === 3 ? -2 : 0), ups, { velocity: s % 4 ? 0.5 : 0.62, duration: hits.replace(/[^x]/g, "").length > 1 ? 0.16 : 15 / p.bpm * 14, when: at, roll: 0.004 });
      m.at(at, () => { for (const [l] of LANES) for (let i = 0; i < 16; i++) cells[l][i].classList.toggle("is-now", i === s); });
    } });
    const buttons = (off) => m.actions([["null it · " + (NULLS - used) + " left", ask, { off }]]);
    function ask() { if (want || mode === "null" || over) return; used++; want = true; solo = null; for (const b of grid.querySelectorAll(".null-lane")) b.setAttribute("aria-pressed", "false"); which.lock(true); buttons(true); m.say(""); }
    function judged() {
      lefts.push(left);
      if (left === 0) { over = true; m.say(el("strong", {}, "Silence."), " It's " + p.name + "."); m.actions([["finish", () => done(true)]]); rk.note({ strip: 0, pitch: p.kit === "fd-kit" ? 46 : 49, velocity: 0.8 }); return; }
      if (used >= NULLS) { over = true; for (const [l] of LANES) cells[l].forEach((b, i) => { if (theirs[l][i] !== yours[l][i]) b.classList.add(theirs[l][i] ? "is-found" : "is-wrong"); }); which.lock(false); which.set("theirs"); m.say("It's " + p.name + "."); m.actions([["finish", () => done(false)]]); return; }
      which.lock(false); which.set("yours"); buttons(false); m.say("Not yet.");
    }
    function done(won) {
      clock.stop(); m.quiet();
      // Their beat. What you missed is in the spot colour, what you added is hollow.
      const W = 340, X0 = 48, C = (W - X0) / 16, H = 24, g = svg("svg", { viewBox: "0 0 " + W + " " + H * 3, class: "smm-trace", role: "img", "aria-label": won ? "Their beat, all of it found" : "Their beat, with what was missed and what was added" });
      LANES.forEach(([l, name], r) => { const t = svg("text", { x: 0, y: H * r + 16, class: "tx" }); t.textContent = name; g.append(t); for (let i = 0; i < 16; i++) { const a = theirs[l][i], b = yours[l][i], x = X0 + C * i, y = H * r; g.append(a || b ? svg("rect", { x: x + 1.5, y: y + 3, width: C - 3, height: H - 6, rx: 2, class: a && b ? "inkfill" : a ? "spotfill" : "hollow" }) : svg("path", { d: "M" + (x + C / 2 - 2) + " " + (y + H / 2) + "h4", class: "ln thin" })); } });
      m.finish({ trace: g, share: lefts.join(" → ") + " left", value: won ? used : NULLS + left, text: won ? String(used) : String(left), unit: won ? (used === 1 ? "null to silence" : "nulls to silence") : left === 1 ? "hit left over" : "hits left over", detail: p.name + ", " + p.bpm + " bpm" });
    }
    m.onkey = (e) => { if (e.key === " " && !/BUTTON|A/.test(e.target.tagName)) { e.preventDefault(); if (mode !== "null" && !which.el.firstChild.disabled) which.flip(); } };
    m.test = { state: () => ({ used, mode, left, over, wrong: wrong(), name: p.name }), solve() { for (const [l] of LANES) theirs[l].forEach((v, i) => { if (v !== yours[l][i]) cells[l][i].click(); }); }, theirs };
    which.set("theirs"); buttons(false); m.say("Tap a name to solo it.");
  },
});
