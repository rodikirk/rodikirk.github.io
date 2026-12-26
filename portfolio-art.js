// The Melodics screens of the portfolio, drawn and playable: the app itself, then the three ideas.
// Every colour is a role from rk-design (sub.css says which part takes which), so the drawings follow the field.
(() => {
  const NS = "http://www.w3.org/2000/svg", still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TELL = {
    app: "The app, drawn: notes travel along four lines towards an upright line, and an instrument is plugged in below. Tap the instrument in time with the notes. Choose drums, keys or pads.",
    middle: "Three lines: a whole song as one long curve, a riff as joined-up notes, and single notes on their own. The riff is lit.",
    flow: "A channel running uphill between too hard and too easy, with a line staying inside it. Drag the bead out of the channel and the line changes.",
    songs: "A record playing. Each time it goes round, a bead runs down a line to the people who wrote the song.",
  };
  const start = (el) => {
    const kind = el.dataset.art, svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 400 400"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", TELL[kind]); el.append(svg);
    const mk = (t, a, p = svg) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); p.append(n); return n; };
    const say = (x, y, s, anchor = "start", p = svg) => { const t = mk("text", { x, y, "text-anchor": anchor, class: "say" }, p); t.textContent = s; return t; };
    const at = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 400, (e.clientY - r.top) / r.height * 400]; };
    // Drawn only while it is on screen. With less motion asked for, it is drawn once and again after each touch.
    const loop = (f) => { let seen = false, id = 0, t = 0, last = 0;
      const go = (now) => { t += Math.min(.05, (now - last) / 1000); last = now; f(t); id = seen && !still ? requestAnimationFrame(go) : 0; };
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !id) { last = performance.now(); id = requestAnimationFrame(go); } }).observe(svg);
      if (still) ["pointerdown", "pointermove", "pointerup"].forEach((n) => svg.addEventListener(n, () => f(t)));
      f(0); };
    // The words in a drawing never come out under 12 px, however small it is drawn.
    new ResizeObserver(([e]) => { if (e.contentRect.width) svg.style.setProperty("--say", Math.max(15, 4900 / e.contentRect.width) + "px"); }).observe(svg);
    ART[kind]({ svg, mk, say, at, loop });
  };

  const ART = {
    app({ svg, mk, say, at, loop }) {
      const LINE = 120, SPEED = 74, STEP = .3, LANES = [62, 100, 138, 176], LAP = 16 * STEP;
      const TUNES = { drums: [[0, 3], [1, 0], [2, 2], [3, 0], [4, 3], [5, 3], [6, 2], [7, 0], [8, 3], [9, 0], [10, 2], [11, 3], [13, 3], [14, 2], [15, 1]],
        keys: [[0, 3], [2, 2], [3, 1], [4, 0], [6, 1], [8, 3], [10, 2], [11, 1], [12, 2], [14, 3]], pads: [[0, 3], [2, 1], [3, 3], [5, 0], [6, 1], [8, 3], [9, 2], [10, 1], [12, 0], [13, 2], [14, 1]] };
      mk("rect", { x: 12, y: 24, width: 376, height: 190, rx: 2, class: "ln" }); LANES.forEach((y) => mk("path", { d: `M13 ${y}H387`, class: "edge" }));
      const notes = mk("g", {}), line = mk("path", { d: `M${LINE} 24V214`, class: "ln on" }), word = say(LINE, 14, "", "middle"); word.classList.add("loud");
      mk("path", { d: "M200 214C200 236 200 236 200 254", class: "ln" });
      const bodies = {}, parts = {}, tabs = {}; let on = "drums";
      const body = (name, shapes) => { const g = bodies[name] = mk("g", {}); parts[name] = shapes.map(([lane, t, a]) => { const n = mk(t, { ...a, class: lane < 0 ? "part rest" : "part" }, g); n.lane = lane; return n; }); };
      body("drums", [[0, "circle", { cx: 122, cy: 280, r: 24 }], [-1, "circle", { cx: 278, cy: 280, r: 24 }], [1, "circle", { cx: 176, cy: 276, r: 19 }], [-1, "circle", { cx: 224, cy: 276, r: 19 }], [2, "circle", { cx: 150, cy: 322, r: 22 }], [3, "circle", { cx: 206, cy: 324, r: 27 }], [-1, "circle", { cx: 262, cy: 322, r: 21 }]]);
      body("keys", [...[3, -1, 2, -1, 1, -1, 0, -1].map((l, i) => [l, "rect", { x: 104 + i * 24, y: 258, width: 24, height: 86, rx: 2 }]), ...[0, 1, 3, 4, 5].map((i) => [-2, "rect", { x: 120 + i * 24, y: 258, width: 16, height: 50, rx: 2 }])]);
      body("pads", [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [[-1, 0, 1, -1, 3, -1, -1, 2][i], "rect", { x: 112 + (i % 4) * 45, y: 257 + (i >> 2) * 45, width: 41, height: 41, rx: 2 }]));
      parts.keys.forEach((n) => { if (n.lane === -2) n.classList.add("black"); });
      Object.keys(bodies).forEach((name, i) => { const t = tabs[name] = say(110 + i * 90, 384, name, "middle"); const hit = mk("rect", { x: 66 + i * 90, y: 354, width: 88, height: 46, class: "hit", role: "button", tabindex: 0, "aria-label": name });
        const go = () => { on = name; dress(); }; hit.addEventListener("click", go); hit.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }); });
      let now = 0, mine = -9, since = 0, hits = new Map(), lit = [-9, -9, -9, -9], said = -9, pool = [];
      const dress = () => { hits.clear(); mine = -9; for (const n in bodies) { bodies[n].style.display = n === on ? "" : "none"; tabs[n].classList.toggle("loud", n === on); } };
      dress();
      const near = (span) => { const out = [], from = Math.floor((now - 2) / LAP); for (let lap = Math.max(0, from); lap <= Math.floor((now + 5) / LAP); lap++) TUNES[on].forEach(([s, l]) => { const t = lap * LAP + s * STEP + 1; if (t > now - span[0] && t < now + span[1]) out.push({ t, l, key: t.toFixed(2) + l }); }); return out; };
      const strike = (lane, by) => { lit[lane] = now; if (!by) return; if (now - mine > 5) since = now; mine = now;
        const n = near([.3, .3]).filter((n) => n.l === lane && !hits.has(n.key)).sort((a, b) => Math.abs(a.t - now) - Math.abs(b.t - now))[0]; if (!n) return;
        const d = now - n.t; hits.set(n.key, 1); word.textContent = Math.abs(d) < .09 ? "on time" : d < 0 ? "early" : "late"; said = now; };
      svg.addEventListener("pointerdown", (e) => { const p = parts[on].find((p) => p === e.target); if (p) { const lanes = [0, 1, 2, 3]; if (p.lane >= 0) strike(p.lane, true); else { const c = p.getBBox(), best = parts[on].filter((q) => lanes.includes(q.lane)).sort((a, b) => Math.abs(a.getBBox().x - c.x) - Math.abs(b.getBBox().x - c.x))[0]; strike(best.lane, true); } } });
      loop((t) => { now = t; const show = near([1.4, 3.6]);
        if (now - mine > 5) show.forEach((n) => { if (n.t <= now && !hits.has(n.key)) { hits.set(n.key, 1); if (now - n.t < .2) strike(n.l); } });
        // Someone is playing: a note that has gone by without them is a miss. It waits its turn behind what their last tap was.
        else show.forEach((n) => { if (n.t > since && now - n.t > .3 && !hits.has(n.key)) { hits.set(n.key, 2); if (now - said > .35) { word.textContent = "missed"; said = now; } } });
        while (pool.length < show.length) pool.push(mk("rect", { width: 16, height: 16, rx: 2 }, notes));
        pool.forEach((r, i) => { const n = show[i], x = n ? LINE + (n.t - now) * SPEED : -99; r.style.display = n && x > 22 && x < 378 ? "" : "none"; if (n) { r.setAttribute("x", x - 8); r.setAttribute("y", LANES[n.l] - 8); r.setAttribute("class", ["note", "note got", "note miss"][hits.get(n.key) || 0]); } });
        parts[on].forEach((p) => p.classList.toggle("lit", p.lane >= 0 && now - lit[p.lane] < .16)); if (now - said > .7) word.textContent = ""; });
    },

    middle({ svg, mk, say, at, loop }) {
      const X = [40, 86, 126, 172, 206, 252, 306, 360], Y = [0, -34, -16, -50, 8, 24, -28, 0], rows = [104, 214, 322];
      const curve = X.map((x, i) => (i ? `S${x - 18} ${rows[1] + Y[i]} ${x} ${rows[1] + Y[i]}` : `M${x} ${rows[1]}`)).join("");
      const lines = [mk("path", { d: `M40 ${rows[0]}C120 ${rows[0] - 110} 280 ${rows[0] - 110} 360 ${rows[0]}`, class: "ln" }), mk("path", { d: curve, class: "ln" })];
      const dots = rows.map((y, r) => (r ? X.map((x, i) => mk("circle", { cx: x, cy: r === 1 ? y + Y[i] : y, r: r === 1 ? 6 : 4, class: "dot" })) : []));
      say(40, rows[0] + 26, "a whole song"); say(40, rows[1] + 56, "a riff you know"); say(40, rows[2] + 32, "single notes");
      const bead = mk("circle", { r: 10, class: "bead" }); let row = 1, from = 0, now = 0;
      const light = () => { lines.forEach((l, i) => l.classList.toggle("on", i === row)); dots.forEach((d, i) => d.forEach((c) => c.classList.toggle("on", i === row))); };
      svg.addEventListener("pointerdown", (e) => { const y = at(e)[1]; row = y < 150 ? 0 : y < 285 ? 1 : 2; from = now; light(); }); light();
      loop((t) => { now = t; const k = ((t - from) / (row ? 4 : 8)) % 1, q = row === 2 ? { x: X[Math.floor(k * 8)], y: rows[2] } : lines[row].getPointAtLength(lines[row].getTotalLength() * k); bead.setAttribute("cx", q.x); bead.setAttribute("cy", q.y); });
    },

    flow({ svg, mk, say, at, loop }) {
      mk("path", { d: "M10 312L312 10", class: "edge" }); mk("path", { d: "M88 390L390 88", class: "edge" }); say(34, 60, "too hard"); say(366, 354, "too easy", "end");
      const line = mk("path", { class: "ln on" }), bead = mk("circle", { r: 12, class: "bead" }); let off = 0, want = 0, along = .55, held = false;   // off: how far the bead is from the middle of the channel
      const move = (e) => { const [x, y] = at(e); along = Math.min(.92, Math.max(.08, (x - 49 + 351 - y) / 604)); want = Math.min(130, Math.max(-130, (400 - x - y) / 1.414)); };
      svg.addEventListener("pointerdown", (e) => { held = true; svg.setPointerCapture(e.pointerId); move(e); }); svg.addEventListener("pointermove", (e) => { if (held) move(e); });
      ["pointerup", "pointercancel"].forEach((n) => svg.addEventListener(n, () => { held = false; want = 0; }));
      // A finger that lands on the bead moves the bead, whichever way it goes. Anywhere else, up and down still scrolls the page.
      svg.addEventListener("touchstart", (e) => { const [x, y] = at(e.touches[0]); if (Math.hypot(x - bead.getAttribute("cx"), y - bead.getAttribute("cy")) < 48) e.preventDefault(); }, { passive: false });
      loop((t) => { off += (want - off) * (still ? 1 : .12); if (!held) along += (.55 + .3 * Math.sin(t * .35) - along) * .03;
        const hard = Math.max(0, off - 48) / 82, easy = Math.max(0, -off - 48) / 82, pts = [];
        const point = (u, shake) => { const close = Math.exp(-(((u - along) / .22) ** 2)), d = Math.sin(u * 19 - t * 1.2) * 20 * (1 - hard) * (1 - easy) * Math.sin(Math.PI * u) + (off + shake * hard * 17) * close, s = 49 + u * 302; return [s - d * .707, 400 - s - d * .707]; };
        for (let i = 0; i <= 80; i++) pts.push(point(i / 80, i % 2 ? 1 : -1).map((n) => n.toFixed(1)).join(" "));
        const [x, y] = point(along, 0); line.setAttribute("d", "M" + pts.join("L")); bead.setAttribute("cx", x); bead.setAttribute("cy", y); });
    },

    songs({ svg, mk, say, loop }) {
      const g = mk("g", {}); [128, 112, 98, 84, 70].forEach((r, i) => mk("circle", { cx: 150, cy: 160, r, class: i ? "edge" : "ln" }, g));
      mk("circle", { cx: 150, cy: 160, r: 44, class: "bead" }, g); mk("path", { d: "M150 48V90", class: "ln" }, g); mk("circle", { cx: 150, cy: 160, r: 4, class: "hole" }, g);
      const way = mk("path", { d: "M150 288C150 360 240 352 339 352", class: "ln" }); [0, 1, 2].forEach((i) => mk("circle", { cx: 348, cy: 324 + i * 28, r: 9, class: "ring" }));
      say(296, 160, "you play it"); say(326, 300, "they get paid", "middle"); const bead = mk("circle", { r: 8, class: "bead" }); let turn = 0, last = 0, push = 0;
      svg.addEventListener("pointerdown", () => (push = 5));
      loop((t) => { turn += (t - last) * (.28 + push * .28); last = t; push *= .97; g.setAttribute("transform", `rotate(${turn * 360} 150 160)`); const q = way.getPointAtLength(way.getTotalLength() * Math.min(1, (turn % 1) * 1.4)); bead.setAttribute("cx", q.x); bead.setAttribute("cy", q.y); });
    },
  };
  document.querySelectorAll("[data-art]").forEach(start);
})();
