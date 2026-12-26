// place: the sketches are one place. Choosing another from the menu does not load a page: what you leave rings on and fades,
// its lines turn into the lines of the next one, and the sound is already on when you get there. The address changes as it
// always did, and every sketch still opens by itself from its own address. If anything goes wrong here, the page loads.
//
//   Place.go(address)     go to another sketch
//   Place.core(fn)        run fn as part of the site and not of the sketch, so what it starts is not swept up on leaving
//   Place.drawn           true if the sketch that is open uses p5's canvas
//   outline()             each sketch has one: { lines: [[x, y, x, y, ...], ...], dots: [[x, y, r], ...] }, what it looks like now
//
// How: this file runs first and stands behind addEventListener, the timers and ResizeObserver, so everything a sketch starts
// carries its name and goes when it goes. The first sketch runs as the page's own scripts. Any other has its scripts joined
// and run inside a function, so each starts afresh and none can trip over another's names. A sketch needs to know none of this,
// but it must not count on "load" or "DOMContentLoaded" (they have been), and must find its parts when it runs, not before.
const Place = (() => {
  const CORE = ["place.js", "bar.js", "p5.min.js", "rk-sound.global.js", "common.js", "theme.js", "start.js"];
  const file = (url) => new URL(url, location.href).pathname.split("/").pop(), isCore = (url) => CORE.includes(file(url));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const raw = { on: EventTarget.prototype.addEventListener, later: window.setTimeout.bind(window), every: window.setInterval.bind(window), frame: window.requestAnimationFrame.bind(window), Watch: window.ResizeObserver };

  // ---------- whose is it ----------
  const sketch = () => ({ gone: false, end: new AbortController(), watches: [], ticks: [] });
  let open = sketch(), owner = null, booting = true, usesP5 = false;
  // While the page loads, a script that is not one of the site's own is the sketch.
  const whose = () => { if (!booting) return owner; const s = document.currentScript; return owner || (s && s.src && !isCore(s.src) ? open : null); };
  function as(who, fn) { const was = owner, boot = booting; owner = who; booting = false; try { return fn(); } finally { owner = was; booting = boot; } }
  EventTarget.prototype.addEventListener = function (type, fn, options) {
    const who = whose(); if (!who || (options && options.signal)) return raw.on.call(this, type, fn, options);
    return raw.on.call(this, type, fn, { ...(typeof options === "object" ? options : { capture: !!options }), signal: who.end.signal });
  };
  const only = (who, fn) => (who && typeof fn === "function" ? (...a) => { if (!who.gone) as(who, () => fn(...a)); } : fn);   // and what that starts is its own too
  window.setTimeout = (fn, ...a) => raw.later(only(whose(), fn), ...a);
  window.setInterval = (fn, ...a) => { const who = whose(), id = raw.every(only(who, fn), ...a); if (who) who.ticks.push(id); return id; };
  window.requestAnimationFrame = (fn) => raw.frame(window.p5 && p5.instance && fn === p5.instance._draw ? fn : only(whose(), fn));   // p5's own loop goes on from one sketch to the next
  if (raw.Watch) window.ResizeObserver = class extends raw.Watch { constructor(fn) { super(fn); const who = whose(); if (who) who.watches.push(this); } };
  // From its setup on, everything is the sketch's unless it is run through core().
  raw.on.call(document, "DOMContentLoaded", () => {
    usesP5 = !!window.p5;
    const first = window.setup, begin = () => { owner = open; booting = false; };
    if (usesP5 && typeof first === "function") window.setup = () => { begin(); first(); }; else raw.later(begin);
  });

  // ---------- fetching ----------
  const kept = new Map(), text = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url + ": " + r.status); return r.text(); });
  // A sketch's page and its scripts. Asked for as the menu opens, so it is here by the time one is chosen.
  function get(url) {
    if (!kept.has(url)) {
      const job = text(url).then(async (html) => {
        const page = new DOMParser().parseFromString(html, "text/html");
        const srcs = [...page.querySelectorAll("script[src]")].map((s) => s.getAttribute("src"));
        const own = srcs.filter((s) => !isCore(s)), code = await Promise.all(own.map(text));
        return { url, page, p5: srcs.find((s) => file(s) === "p5.min.js"), code: code.map((c, i) => `// ${own[i]}\n${c}`).join("\n;\n"), styles: [...page.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute("href")) };
      });
      kept.set(url, job); job.catch(() => kept.delete(url));
    }
    return kept.get(url);
  }
  // Styles come in switched off, and before phone.css, which has the last word.
  function dress(styles) {
    const have = [...document.querySelectorAll('link[rel="stylesheet"]')], last = have.find((l) => file(l.href) === "phone.css"), wait = [];
    const named = (l) => file(l.getAttribute("href")), wanted = styles.map((s) => file(s));
    for (const s of styles) if (!have.some((l) => named(l) === file(s))) {
      const l = Object.assign(document.createElement("link"), { rel: "stylesheet", href: s, media: "not all" });
      wait.push(new Promise((ok, no) => { l.onload = ok; l.onerror = () => no(new Error(s)); })); last.before(l); have.push(l);
    }
    return Promise.all(wait).then(() => () => { for (const l of have) if (wanted.includes(named(l))) l.media = "all"; else l.remove(); });
  }
  const script = (src) => new Promise((ok, no) => { const s = Object.assign(document.createElement("script"), { src }); s.onload = ok; s.onerror = no; document.head.append(s); });

  // ---------- going ----------
  const idle = () => {};   // p5 wants a setup on the window at all times
  let going = false, next = null, stage = null;
  async function go(url, back) {
    url = new URL(url, location.href).href;
    if (going) { next = [url, back]; return; }
    if (url === shown) return;
    going = true;
    try {
      const to = await get(url), change = await dress(to.styles);
      if (to.p5 && !window.p5) { await as(null, () => script(to.p5)); if (!p5.instance) as(null, () => { window.setup = idle; new p5(); }); const c = document.querySelector(".p5Canvas"); if (c) c.parentNode === document.body || (stage = document.createElement("main"), stage.hidden = true, stage.append(c), document.body.prepend(stage)); }   // the first sketch had no use for it
      as(null, () => swap(to, change, back));
    } catch (e) { console.warn("place: " + (e && e.message)); location.href = url; return; }
    going = false;
    if (next) { const [u, b] = next; next = null; go(u, b); }
  }
  let shown = location.href.split("#")[0], outlineOf = () => window.outline && window.outline();
  const picture = () => { try { return outlineOf() || null; } catch (e) { return null; } };
  // The sketch the page was loaded on ran as plain scripts, so its names are everyone's, and one of them can hide a function of p5's
  // (cells has a `scale`). These are the ones hidden; the sketches after it are handed p5's own.
  let hiding = null;
  const hidden = () => (hiding ||= Object.keys(p5.prototype).filter((n) => /^[a-z]\w*$/i.test(n) && typeof window[n] === "function" && typeof p5.instance[n] === "function" && new Function(`try { return ${n} !== window.${n}; } catch (e) { return false; }`)()));
  function swap(to, change, back) {
    const from = picture(), ground = theme(), veil = curtain(from, ground);
    // The one that is leaving.
    document.dispatchEvent(new Event("place-leave"));
    open.gone = true; open.end.abort(); for (const w of open.watches) w.disconnect(); open.ticks.forEach(clearInterval);
    if (window.siteAudio) siteAudio.leave();
    window.setup = idle; window.draw = window.windowResized = window.outline = undefined;
    // Its page, for the next one's. The bar, the menu and the sheet stay, with new words; so does p5's canvas.
    const { page } = to, stays = (el) => el === stage || el.matches(".bar, #set, #about, script, .crossing");
    // p5 puts its canvas in the first main there is, which may be a sketch's own. It gets one to itself.
    const drawn = document.querySelector(".p5Canvas"); if (drawn) { stage ||= document.createElement("main"); stage.append(drawn); document.body.prepend(stage); stage.hidden = !to.p5; }
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    for (const el of [...document.body.children]) if (!stays(el)) el.remove();
    change();
    const root = document.documentElement; root.className = page.documentElement.className; root.style.removeProperty("--rk-bpm"); document.body.className = page.body.className;
    for (const el of [...page.body.children]) if (!el.matches(".bar, #set, #about, script")) document.body.append(document.importNode(el, true));
    words(page);
    if (!back) history.pushState(null, "", to.url); shown = to.url;
    field();
    // The one that is arriving.
    open = sketch(); owner = open; usesP5 = !!to.p5;
    const hid = to.p5 ? hidden() : [], made = new Function(...hid, `return (function () {\n${to.code}\n;const _ = (f) => { try { return f(); } catch (e) {} };\nreturn { setup: _(() => setup), draw: _(() => draw), windowResized: _(() => windowResized), outline: _(() => outline) };\n})();\n//# sourceURL=${file(to.url) || "home"}.js`)(...hid.map((n) => p5.instance[n].bind(p5.instance)));
    outlineOf = made.outline || window.outline || (() => null);
    if (to.p5) {
      // in c puts its own on the window. p5 has them there by now, or takes them from the function.
      const start = window.setup === idle ? made.setup : window.setup; window.windowResized ||= made.windowResized; const each = window.draw || made.draw; window.draw = undefined;
      window.setup = idle; start(); window.draw = each;
    } else window.draw = undefined;
    owner = null; if (window.siteAudio) siteAudio.unlock();
    veil.lift();
    raw.later(() => { owner = open; });   // as at the start: from here on it is the sketch's
  }
  // What the bar, the menu, the sheet and the browser say.
  function words(page) {
    const $ = (s) => document.querySelector(s), its = (s) => page.querySelector(s), copy = (s, what) => { const a = $(s), b = its(s); if (a && b) for (const k of [].concat(what)) if (b.hasAttribute(k)) a.setAttribute(k, b.getAttribute(k)); };
    document.title = page.title;
    copy('meta[name="description"]', "content"); copy('link[rel="canonical"]', "href"); copy(".bar-name", ["href", "aria-label"]);
    $(".bar-pick b").textContent = its(".bar-pick b").textContent; $(".bar-name").innerHTML = its(".bar-name").innerHTML;
    const a = $("#about"), b = its("#about"); a.querySelector("h2").textContent = b.querySelector("h2").textContent;
    for (const p of [...a.children]) if (!p.matches(".sheethead")) p.remove();
    for (const p of [...b.children]) if (!p.matches(".sheethead")) a.append(document.importNode(p, true));
    const here = its("#set [aria-current]"); for (const l of document.querySelectorAll("#set a")) l.toggleAttribute("aria-current", false);
    if (here) { const l = [...document.querySelectorAll("#set a")].find((x) => x.dataset.key === here.dataset.key); if (l) l.setAttribute("aria-current", "page"); }
  }
  // A colour at random, so no two walks round are the same: never the one before, nor the two before that, nor one too like the last to see it shift.
  const seen = [];
  function field() {
    if (!window.RKField) return;
    const now = rgb(theme().bg), unlike = (n) => Math.hypot(...rgb(THEMES[FIELDS.indexOf(n)].bg).map((v, i) => v - now[i])) > 60;
    seen.push(RKField.name); if (seen.length > 3) seen.shift();
    const fresh = FIELDS.filter((n) => !seen.includes(n) && unlike(n));
    RKField.set(fresh[Math.floor(Math.random() * fresh.length)]);
  }

  // ---------- the lines of one become the lines of the other ----------
  const POINTS = 96, TIME = 800;
  // The same line as POINTS points, evenly spaced along it.
  function even(line) {
    const out = new Float32Array(POINTS * 2), far = [0]; for (let i = 2; i < line.length; i += 2) far.push(far[far.length - 1] + Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]));
    const all = far[far.length - 1]; let k = 0;
    for (let i = 0; i < POINTS; i++) { const d = (all * i) / (POINTS - 1); while (k < far.length - 2 && far[k + 1] < d) k++; const f = far.length > 1 && far[k + 1] > far[k] ? (d - far[k]) / (far[k + 1] - far[k]) : 0, j = Math.min(k + 1, far.length - 1); for (const a of [0, 1]) out[2 * i + a] = line[2 * k + a] + (line[2 * j + a] - line[2 * k + a]) * f; }
    return out;
  }
  // Each one in the longer list gets a partner in the shorter: a line can split in two, or two become one.
  const pair = (a, b) => { const n = Math.max(a.length, b.length); return a.length && b.length ? Array.from({ length: n }, (_, i) => [a[Math.floor((i * a.length) / n)], b[Math.floor((i * b.length) / n)]]) : []; };
  // The colours turn on the same clock as the lines, and on the page itself: the bar, the controls and the strips Safari tints
  // round the page all read these. `shade` is where they have got to, so a change begun in the middle of another goes on from there.
  const TINTS = { ground: "bg", ink: "fg", dim: "dim", line: "line" }, rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), css = (c) => `rgb(${c.map(Math.round)})`;
  const shades = (t) => Object.fromEntries(Object.values(TINTS).map((k) => [k, rgb(t[k])]));
  let shade = null, cover = null;
  function tint(to) {
    shade = to; const root = document.documentElement.style, meta = document.querySelector('meta[name="theme-color"]');
    for (const name in TINTS) if (to) root.setProperty("--rk-" + name, css(to[TINTS[name]])); else root.removeProperty("--rk-" + name);
    if (meta && to) meta.content = "#" + to.bg.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  }
  function curtain(from, ground) {
    const was = shade || shades(ground); if (cover) cover.remove(); if (!calm.matches) tint(was);
    const c = cover = Object.assign(document.createElement("canvas"), { className: "crossing", ariaHidden: "true" }), q = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    c.width = W * q; c.height = H * q; document.body.append(c); const x = c.getContext("2d"); x.scale(q, q); x.lineCap = x.lineJoin = "round";
    const path = (p, r, k, s) => { x.beginPath(); for (let i = 0; i < POINTS; i++) { const wave = s * Math.sin((i / (POINTS - 1)) * Math.PI * 3), X = p[2 * i] + (r[2 * i] - p[2 * i]) * k, Y = p[2 * i + 1] + (r[2 * i + 1] - p[2 * i + 1]) * k + wave; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); } x.stroke(); };
    const paint = (lines, dots, t, k) => {
      x.fillStyle = css(t.bg); x.fillRect(0, 0, W, H); x.strokeStyle = x.fillStyle = css(t.fg); x.lineWidth = 1.4; x.globalAlpha = 0.7;
      lines.forEach(([p, r], i) => path(p, r, k, k > 0 && k < 1 ? 7 * Math.sin(k * Math.PI) * (i % 2 ? 1 : -1) : 0));   // they shake a little on the way, as strings do
      x.globalAlpha = 1; for (const [p, r] of dots) { x.beginPath(); x.arc(p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k, Math.max(0, p[2] + (r[2] - p[2]) * k), 0, 7); x.fill(); }
    };
    const drawn = (o) => ({ lines: o ? o.lines.map(even) : [], dots: (o && o.dots) || [] }), a = drawn(from);
    paint(a.lines.map((l) => [l, l]), a.dots.map((d) => [d, d]), was, 0);
    return { lift() {
      const now = shades(theme()), away = () => { c.style.opacity = 0; raw.later(() => { c.remove(); if (cover === c) cover = null; }, 240); };
      if (calm.matches) { away(); return; }
      let t0 = null; const step = (t) => {
        if (cover !== c) return;   // another change has begun
        t0 ??= t; const u = Math.min(1, (t - t0) / TIME), k = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
        // The ground turns all the way through. The ink flips half way, or for a while it would be the colour of the ground.
        const slow = u * u * (3 - 2 * u), quick = Math.max(0, Math.min(1, (u - 0.48) * 25)), turned = {};
        for (const part in was) turned[part] = was[part].map((v, i) => v + (now[part][i] - v) * (part === "bg" ? slow : quick));
        // Where the next one is now, not where it was at first: it may still be finding its shape. Dots with no partner grow from nothing, or go to nothing.
        const b = drawn(picture()), dots = a.dots.length && b.dots.length ? pair(a.dots, b.dots) : [...a.dots.map((d) => [d, [d[0], d[1], 0]]), ...b.dots.map((d) => [[d[0], d[1], 0], d])];
        paint(pair(a.lines, b.lines), dots, turned, k);
        if (u < 1) { tint(turned); raw.frame(step); } else { tint(now); tint(null); away(); }
      };
      raw.frame(step);
    } };
  }

  // ---------- the ways to go ----------
  const inside = (a) => { const l = a && a.closest && a.closest("#set li a, .bar-name"); return l && document.querySelector("#set li a") && !document.querySelector("#set .menu-door[aria-current]") ? l : null; };
  raw.on.call(document, "click", (e) => {
    const a = inside(e.target); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); const menu = document.getElementById("set"); if (menu.matches(":popover-open")) menu.hidePopover();
    const at = new URL(a.href, location.href).href; if (at !== shown) go(at);
  });
  raw.on.call(document, "toggle", (e) => { if (e.target.id === "set" && e.newState === "open" && !(navigator.connection && navigator.connection.saveData)) for (const a of document.querySelectorAll("#set li a")) get(a.href).catch(() => {}); }, true);
  raw.on.call(window, "popstate", () => { const at = location.href.split("#")[0]; if (at !== shown) go(at, true); });

  return { go, core: (fn) => as(null, fn), get drawn() { return usesP5; } };
})();
window.Place = Place;
