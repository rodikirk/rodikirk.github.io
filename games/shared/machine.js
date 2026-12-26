// What all the games share: the engine, the day's puzzle, the clock, the screens and the parts you touch.
// A game is one module that calls machine({ id, load, strips, start(m) }). See decks.js for the pattern.
import { RKSound, RKOffline } from "../rk-sound/rk-sound.js";
import { RKField, rkSymbol } from "../rk/rk.js";
import { GAMES, ORDER, SITE, HOME } from "./games.js";
import { GAME_NAMES } from "./names.js";
import { today, seeded, scores, scoreText, units, fmt } from "./day.js";
export { today, seeded, scores, scoreText, units, fmt };

/* ---------- small things ---------- */
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
export const db = (d) => Math.pow(10, d / 20);
export const pick = (r, a) => a[Math.floor(r() * a.length)];
export function shuffled(r, a) { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "html") e.innerHTML = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.filter((x) => x != null)); return e;
}
const NS = "http://www.w3.org/2000/svg";
export function svg(tag, attrs = {}, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; }
export function drawnName(id) {
  const n = GAME_NAMES[id], box = el("span", { class: "smm-name", role: "img", "aria-label": id });
  box.style.setProperty("--ratio", n.ratio); box.innerHTML = n.svg.replace("<svg ", '<svg aria-hidden="true" '); return box;
}

/* ---------- parts ---------- */
// A bead on a string: the one control these games use. Drag anywhere near it; it moves by as much as you do, so it never jumps.
// o: { label, min, max, value, step, vertical, flip (more is down), marks: [values], say: (v) => text, on: (v) => {}, grab: (held) => {} }
export function bead(o) {
  const box = el("div", { class: "smm-bead" + (o.vertical ? " is-tall" : ""), role: "slider", tabindex: "0", "aria-label": o.label, "aria-valuemin": o.min, "aria-valuemax": o.max, "aria-orientation": o.vertical ? "vertical" : "horizontal" });
  const dot = el("i", { class: "smm-bead__dot" });
  for (const v of o.marks || []) { const k = el("i", { class: "smm-bead__mark" }); k.style.setProperty("--at", place(v)); box.append(k); }
  box.append(dot);
  let value = o.value, held = null, off = false;
  function place(v) { const p = (v - o.min) / (o.max - o.min); return o.vertical && !o.flip ? 1 - p : p; }
  const snap = (v) => { const s = o.step || 0; return clamp(s ? Math.round(v / s) * s : v, o.min, o.max); };
  const draw = () => { box.style.setProperty("--at", place(value)); box.setAttribute("aria-valuenow", +value.toFixed(3)); if (o.say) box.setAttribute("aria-valuetext", o.say(value)); };
  const set = (v, tell = true) => { const n = snap(v); if (n === value) return; value = n; draw(); if (tell && o.on) o.on(value); };
  box.addEventListener("pointerdown", (e) => {
    if (off) return; e.preventDefault(); box.focus({ preventScroll: true }); box.setPointerCapture(e.pointerId);
    held = { at: o.vertical ? e.clientY : e.clientX, from: value }; box.classList.add("is-held"); if (o.grab) o.grab(true);
  });
  box.addEventListener("pointermove", (e) => {
    if (!held || off) return; const size = (o.vertical ? box.clientHeight : box.clientWidth) - 20;
    let d = ((o.vertical ? e.clientY : e.clientX) - held.at) / size; if (o.vertical && !o.flip) d = -d; set(held.from + d * (o.max - o.min));
  });
  const drop = () => { if (held) { held = null; box.classList.remove("is-held"); if (o.grab) o.grab(false); } };
  box.addEventListener("pointerup", drop); box.addEventListener("pointercancel", drop);
  box.addEventListener("keydown", (e) => {
    const way = { ArrowRight: 1, ArrowUp: o.flip ? -1 : 1, ArrowLeft: -1, ArrowDown: o.flip ? 1 : -1 }[e.key]; if (!way || off) return;
    e.preventDefault(); set(value + way * (o.key || o.step || (o.max - o.min) / 200) * (e.shiftKey ? 5 : 1));
  });
  draw();
  return { el: box, get value() { return value; }, set, lock(on = true) { off = on; if (on) drop(); else for (const t of box.querySelectorAll(".smm-bead__truth")) t.remove(); box.classList.toggle("is-locked", on); box.setAttribute("aria-disabled", on); },
    truth(v) { const t = el("i", { class: "smm-bead__truth" }); t.style.setProperty("--at", place(v)); box.append(t); } };
}
// Did this click come from a key or a screen reader, not a finger or mouse? Those were already answered on the way down,
// and a phone's click after a tap can look just like a keyboard's.
let lastPress = -1e9; addEventListener("pointerdown", () => { lastPress = performance.now(); }, true); addEventListener("pointerup", () => { lastPress = performance.now(); }, true);
export const byKey = (e) => !e.detail && performance.now() - lastPress > 600;
// Pick one of a few words. The chosen one stands on a string.
export function doors(label, options, on) {
  const box = el("div", { class: "rk-doors smm-doors", role: "radiogroup", "aria-label": label }); let value = null;
  const all = options.map(([id, text]) => el("button", { type: "button", role: "radio", "data-id": id, onclick: () => set(id) }, text)); box.append(...all);
  function set(id, tell = true) { value = id; for (const b of all) { const me = b.dataset.id === id; b.setAttribute("aria-checked", me); b.tabIndex = me ? 0 : -1; } if (tell && on) on(id); }
  box.addEventListener("keydown", (e) => { const i = all.findIndex((b) => b.dataset.id === value), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const n = all[(i + d + all.length) % all.length]; n.focus(); set(n.dataset.id); } });
  return { el: box, get value() { return value; }, set, lock(on) { for (const b of all) b.disabled = on; }, flip() { const i = options.findIndex((x) => x[0] === value); set(options[(i + 1) % options.length][0]); } };
}
// early / on / late, with its shape, its word and the number.
export function signal(ms, near = 25) {
  const kind = Math.abs(ms) <= near ? "on" : ms < 0 ? "early" : "late";
  return el("span", { class: "rk-signal rk-signal--" + kind, html: rkSymbol(kind) + "<span>" + (kind === "on" ? "on" : kind) + " · " + fmt(Math.abs(ms)) + " ms</span>" });
}
// Eight columns by two rows on a phone, one row of sixteen when there is room.
export function steps(n, make) { const g = el("div", { class: "smm-steps" }); for (let i = 0; i < n; i++) { const b = make(i); if (i % 4 === 0) b.classList.add("is-beat"); g.append(b); } return g; }

/* ---------- the machine ---------- */
export function machine(def) {
  const id = def.id, info = GAMES[id], root = document.getElementById("app");
  const here = new URL("../", import.meta.url).href;
  document.title = id + " · " + SITE.name;
  RKField.start({ mark: "games", fallback: info.field });
  let saved = null; try { saved = localStorage.getItem("smm-field:" + id); } catch (e) {}
  RKField.set(saved || info.field, false);

  const rk = RKSound.start({ baseUrl: here + "rk-sound/", strips: def.strips || 5, quality: "auto", pauseWhenHidden: true });
  let broken = null; rk.onerror = (t) => { console.warn(t); if (rk.failed) { broken = rk.failed; fail(); } };
  if (def.colour !== false) rk.master.colour();
  const loaded = Promise.all((def.load || []).map((p) => (typeof p === "string" ? rk.loadPreset(p) : rk.loadInstrument(p))));
  loaded.catch((e) => { broken = String(e && e.message || e); fail(); });

  const m = { id, rk, daily: true, rnd: Math.random, clocks: [], stage: null };
  let queue = [], raf = 0, tick = 0, alive = 0;

  /* time: everything is planned on the engine's clock and drawn when it is heard */
  m.now = () => rk.now();
  m.heard = () => rk.now() - rk.outputLatency;
  m.at = (time, fn) => { queue.push({ time, fn, run: alive }); };
  const drain = () => { const t = m.heard(); if (!queue.length) return; const due = queue.filter((q) => q.time <= t).sort((a, b) => a.time - b.time); if (!due.length) return; queue = queue.filter((q) => q.time > t); for (const q of due) if (q.run === alive) q.fn(q.time); };
  const frame = () => { raf = requestAnimationFrame(frame); drain(); if (m.onframe) m.onframe(m.heard()); };
  m.wait = (sec) => new Promise((ok) => m.at(m.heard() + sec, ok));
  // When a tap happened, in the time the player was hearing.
  m.tapTime = (e) => m.heard() - (e && e.timeStamp > 0 ? clamp((performance.now() - e.timeStamp) / 1000, 0, 0.2) : 0);
  // A step clock. on(step, time, bar) is called a little ahead of each step, with its exact time.
  m.clock = ({ bpm, steps = 16, per = 4, on, ahead = 0.12, start }) => {
    let n = 0, next = start != null ? start : rk.now() + 0.12, going = true;
    const c = { bpm, get step() { return 60 / c.bpm / per; }, get time() { return next; }, get count() { return n; }, stop() { going = false; clearInterval(timer); }, get going() { return going; }, run };
    function run() { while (going && next < rk.now() + ahead) { const t = next, k = n; n++; next += c.step; on(k % steps, t, Math.floor(k / steps)); } }
    const timer = setInterval(run, 20); m.clocks.push(c); run(); return c;
  };
  m.quiet = () => { for (const c of m.clocks) c.stop(); m.clocks = []; rk.cancelNotes(); rk.allNotesOff(); };
  // Renders notes to a sound the game can cut up. play(off) gets an engine with the same calls.
  m.render = async (seconds, load, play) => {
    const off = await RKOffline.create({ baseUrl: here + "rk-sound/", strips: 4, sampleRate: 48000, context: rk.context });
    for (const p of load) await (typeof p === "string" ? off.loadPreset(p) : off.loadInstrument(p));
    play(off); const r = off.render(seconds + off.latency); const skip = Math.round(off.latency * 48000); off.destroy();
    return { left: r.left.slice(skip), right: r.right.slice(skip), sampleRate: 48000 };
  };

  /* screens */
  // While you play there is only the way out: the colour is for before and after.
  const top = (playing) => el("header", { class: "smm-top" },
    el("a", { class: "smm-icon", href: "./", "aria-label": "all games", html: rkSymbol("arrow-left") }),
    el("h1", { class: "smm-top__name" }, id), m.count = el("span", { class: "rk-label smm-top__count" }),
    playing ? null : el("button", { class: "smm-icon", type: "button", "aria-label": "change the colour", html: '<rk-mark kind="games" bare></rk-mark>', onclick: () => { const all = RKField.names; RKField.set(all[(all.indexOf(RKField.name) + 1) % all.length], false); try { localStorage.setItem("smm-field:" + id, RKField.name); } catch (e) {} } }));
  const sign = (text) => el("p", { class: "rk-small rk-dim rk-sig smm-sign", "data-cat": SITE.cat }, text);
  const dateText = () => new Date().toLocaleDateString("en-NZ", { day: "numeric", month: "long", timeZone: "UTC" }).toLowerCase();
  function screen(kind, ...kids) { root.className = "smm smm--" + kind; root.replaceChildren(...kids.filter(Boolean)); scrollTo(0, 0); }
  function fail() {
    screen("gate", top(), el("div", { class: "smm-loud" }, drawnName(id), el("p", { class: "rk-lead" }, "The sound didn't load, and these games are all sound."), el("button", { class: "rk-go", type: "button", onclick: () => location.reload() }, "try again")));
  }
  function gate() {
    const had = scores.today(id);
    const go = el("button", { class: "rk-go", type: "button", id: "go", onclick: () => begin(had == null, go) }, had == null ? "play today's" : "play another");
    screen("gate", top(), el("div", { class: "smm-loud" }, drawnName(id), el("p", { class: "rk-lead smm-how" }, info.how),
      had == null ? null : el("p", { class: "rk-body" }, "Today: " + scoreText(id, had)), el("div", { class: "smm-row" }, go)), sign("Sound on"));
  }
  async function begin(daily, button) {
    rk.unlocker && rk.context.resume();
    if (button) { button.setAttribute("aria-disabled", "true"); button.textContent = "loading"; }
    try { await rk.ready; await loaded; } catch (e) { return fail(); }
    if (broken) return fail();
    m.quiet(); alive++; queue = []; m.onframe = null; m.onkey = null; m.onkeyup = null;
    m.daily = daily; m.seed = daily ? id + ":" + today() : id + ":" + Math.random(); m.rnd = seeded(m.seed); m.human = seeded(m.seed + ":hand");   // human: for touch only, so it never moves the puzzle
   
    m.say = say; m.actions = actions; m.round = (i, n) => { m.count.textContent = i + " of " + n; };
    const bar = top(true); m.stage = el("main", { class: "smm-stage" }); line = el("p", { class: "rk-body smm-say", role: "status" }); row = el("div", { class: "smm-row" });
    screen("play", bar, m.stage, el("footer", { class: "smm-foot" }, line, row));
    if (def.setup) def.setup(m);
    if (!raf) { frame(); tick = setInterval(drain, 50); }
    def.start(m);
  }
  let line, row;
  const say = (...text) => line.replaceChildren(...text);
  // One filled button, the rest in outline: actions([["print", fn], ["again", fn]]). The first is the filled one.
  const actions = (list) => { row.replaceChildren(...list.map(([text, fn, o = {}], i) => el("button", { type: "button", class: "rk-go" + (i && !o.fill ? " rk-go--line" : ""), id: "act-" + text.replace(/\W+/g, "-"), onclick: fn, disabled: o.off }, text))); };

  // The end: { value, text (if the number alone won't do), unit, detail, trace: element, play: [label, fn], share: the run as a line or two of marks, giving nothing away }
  m.finish = (r) => {
    const s = scores.save(id, r.value, m.daily), big = r.text || fmt(r.value), unit = r.unit || units(r.value, info.unit);
    // On to the next game down the menu that you haven't played today. Once you have played them all, back to the menu.
    const at = ORDER.indexOf(id) + 1, next = [...ORDER.slice(at), ...ORDER.slice(0, at)].find((g) => g !== id && scores.today(g) == null);
    const shareText = id + " · " + SITE.cat + " · " + (m.daily ? dateText() : "practice") + "\n" + big + (unit[0] === "%" ? "" : " ") + unit + (r.share ? "\n" + r.share : "") + "\n" + HOME + id + ".html";
    m.shareText = shareText;
    const said = el("span", { role: "status" });
    const share = el("button", { type: "button", class: "rk-go" + (next ? " rk-go--line" : ""), id: "share", onclick: async () => {
      if (navigator.share) { try { await navigator.share({ text: shareText }); } catch (e) {} return; }
      try { await navigator.clipboard.writeText(shareText); said.textContent = "Copied."; } catch (e) { said.textContent = "Couldn't copy it here."; }
    } }, "share");
    m.onframe = null; m.onkey = null; m.onkeyup = null;
    screen("result", top(), el("div", { class: "smm-loud" },
      el("p", { class: "rk-poster smm-big" }, el("span", { class: "smm-big__n" }, big), " ", unit === "dB" ? el("span", { class: "smm-asis" }, unit) : unit),
      r.detail ? el("p", { class: "rk-lead" }, r.detail) : null, r.trace || null,
      el("div", { class: "smm-row" }, next ? el("a", { class: "rk-go", id: "next", href: next + ".html" }, "next: " + next) : null, share, el("button", { type: "button", class: "rk-go rk-go--line", id: "again", onclick: () => begin(false) }, "again"), r.play ? el("button", { type: "button", class: "rk-go rk-go--line", id: "hear", onclick: r.play[1] }, r.play[0]) : null),
      said,
      next ? null : el("a", { class: "rk-link", href: "./" }, "that's all of today's")),
      sign("Best: " + scoreText(id, s.best)));
  };
  addEventListener("keyup", (e) => { if (m.onkeyup) m.onkeyup(e); });
  addEventListener("keydown", (e) => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; if (m.onkey) m.onkey(e);
    // Enter presses the filled button, wherever you are.
    if (e.key === "Enter" && !e.defaultPrevented && !/^(BUTTON|A)$/.test(e.target.tagName)) { const b = root.querySelector(".rk-go:not(.rk-go--line):not(:disabled):not([aria-disabled=true])"); if (b) { e.preventDefault(); b.click(); } } });
  // Leave the page and the game stops where it is. Some phones only start sound again from a tap, so ask for one, and don't let it count as playing.
  const hold = el("button", { type: "button", class: "smm-hold" }, "tap to carry on"), check = () => setTimeout(() => { const on = root.classList.contains("smm--play") && document.visibilityState === "visible" && rk.context.state !== "running"; if (on) root.append(hold); else hold.remove(); }, rk.context.state === "running" ? 0 : 400);
  rk.context.addEventListener("statechange", check); document.addEventListener("visibilitychange", check);
  if (location.hash === "#test") window.smm = m;
  gate();
  return m;
}
