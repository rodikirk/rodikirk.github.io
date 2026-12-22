// scale-picker: a button that is a creature, one for each scale in scales.js, and the pop-up that chooses another. The
// creature is drawn in the room its button keeps for it (--room, see scale-picker.css): on a p5 page on the page's own canvas,
// on any other on a canvas in the button.
//   const picker = ScalePicker.mount({ button, start: "minor", choose(scale) {} });
//   picker.draw()               every frame, after the background
//   picker.answer(note, y)      a note was heard, in semitones above D, at that height on the page
//   picker.set(name)            show this scale without calling choose
//   picker.turn(1 or -1)        choose the next or the last one round the loop
//   picker.open                 is the pop-up open
const ScalePicker = (() => {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- the pen ----------
  // The few drawing words the creatures use. They work as p5's do, but on any canvas, so a page need not have p5.
  let g = null, filled = true, lined = true;   // g: the canvas being drawn on
  const TWO_PI = Math.PI * 2, HALF_PI = Math.PI / 2;
  const millis = () => performance.now(), constrain = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fill = (c) => { g.fillStyle = c; filled = true; }, noFill = () => (filled = false);
  const stroke = (c) => { g.strokeStyle = c; lined = true; }, noStroke = () => (lined = false), strokeWeight = (w) => (g.lineWidth = w);
  const ink = () => { if (filled) g.fill(); if (lined) g.stroke(); };
  const line = (x, y, a, b) => { g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); if (lined) g.stroke(); };
  const circle = (x, y, d) => { g.beginPath(); g.arc(x, y, Math.abs(d) / 2, 0, TWO_PI); ink(); };
  const chord = (x, y, d, from, to) => { g.beginPath(); g.arc(x, y, Math.abs(d) / 2, from, to); g.closePath(); ink(); };
  const triangle = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.closePath(); ink(); };
  const bezier = (x, y, ...rest) => { g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(...rest); ink(); };
  const beginShape = () => g.beginPath(), vertex = (x, y) => g.lineTo(x, y), quadraticVertex = (...p) => g.quadraticCurveTo(...p), bezierVertex = (...p) => g.bezierCurveTo(...p);
  const closeShape = () => { g.closePath(); ink(); };

  // ---------- the creatures: each scale its own ----------
  // What they share: the octave goes once round, from D at the top, clockwise, with one limb for each note of the scale at that
  // note's place. So five notes make a simple creature and seven a busy one, and a wide gap in the scale is a gap you can see.
  //   what it is         its body comes from how the scale sounds: see LOOKS
  //   how dark it is     its eyelid: lydian is wide awake, tezeta minor half asleep
  //   the note you play   the limb for that note shakes for as long as it rings, and the eye looks to where it was played
  function creature(m, look = 0, born = millis()) {
    const limbs = m.scale.map((n) => ({ at: (n / 12) * Math.PI * 2 - Math.PI / 2, n, hit: -1e9, home: n === 0 }));
    // Darkness: how far, on average, its notes lie below the middle of the road (dorian).
    const mean = m.scale.reduce((a, b) => a + b) / m.scale.length, even = (12 * (m.scale.length - 1)) / (2 * m.scale.length);
    return { limbs, name: m.name, colour: Scales.LIST.indexOf(Scales.named(m.name)) + 4, lid: constrain(0.14 + (even - mean) * 0.36, 0, 0.6), look, side: 1, born };
  }
  const SMALL = 72;
  // Each body is drawn round (0, 0). `c` has the limbs (`at` its angle now, `far` how far out it reaches, `e` how much it is
  // shaking), R the size, the creature's two colours (body, other) and the ink. `eye` is its size, `pair` two of them.
  const at = (a, far) => [Math.cos(a) * far, Math.sin(a) * far];
  // A soft outline that swells wherever there is a note. `edge` adds to it all the way round.
  function softly(c, size, turnBy = 0, edge = () => 0) {
    beginShape();
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * TWO_PI; let far = 0.5;
      for (const l of c.limbs) { const d = Math.abs(((a - l.rest - turnBy + Math.PI * 5) % (Math.PI * 2)) - Math.PI); far = Math.max(far, 0.5 + (l.far / c.R - 0.5) * Math.exp(-((d / 0.2) ** 2))); }
      vertex(...at(a, (far + edge(i)) * size * c.R));
    }
    closeShape();
  }
  const solid = (colour, edge = 0) => { fill(colour); if (edge) { stroke(colour); strokeWeight(edge); } else noStroke(); };
  const LOOKS = {
    // Soft and plain: one body, nothing sharp.
    minor: { draw(c) { solid(c.body, c.R * 0.08); softly(c, 0.96); } },
    // Seven steps nearly the same: seven tongues nearly the same, each with a bead that buzzes.
    mbira: { eye: 0.56, draw(c) {
      c.limbs.forEach((l, i) => { stroke(i % 2 ? c.other : c.body); strokeWeight(c.R * 0.27); line(0, 0, ...at(l.at, c.R * 0.8 + l.e * l.w * c.R * 0.08)); });
      noStroke(); for (const l of c.limbs) { fill(c.ink); const [x, y] = at(l.at, c.R * 0.82 + l.e * l.w * c.R * 0.08); circle(x + l.e * l.w * c.R * 0.05, y, c.R * 0.11); }
      solid(c.body); circle(0, 0, c.R * 0.95);
    } },
    // Its quarter tones sit between the notes: one body twice, half a semitone apart.
    rast: { draw(c) { solid(c.other, c.R * 0.06); softly(c, 0.97, Math.PI / 12); solid(c.body, c.R * 0.06); softly(c, 0.86, -Math.PI / 24); } },
    // Bright and settled: a sun.
    major: { eye: 0.66, draw(c) {
      solid(c.other, c.R * 0.07); for (const l of c.limbs) triangle(...at(l.at - 0.17, c.R * 0.73), ...at(l.at + 0.17, c.R * 0.73), ...at(l.at, l.far));
      solid(c.body); circle(0, 0, c.R * 1.2);
    } },
    // It floats: open rings on thin stalks, and a big eye. The raised fourth is the ring that is full.
    lydian: { eye: 0.8, draw(c) {
      for (const l of c.limbs) { const [x, y] = at(l.at, l.far - c.R * 0.08), four = l.n === 6; stroke(c.body); strokeWeight(c.R * 0.05); line(0, 0, x, y); if (four) fill(c.other); else fill(c.ground); stroke(four ? c.other : c.body); strokeWeight(c.R * 0.07); circle(x, y, c.R * (four ? 0.3 : 0.2) * (1 + 0.5 * l.e)); }
      solid(c.body); circle(0, 0, c.R * 1.0);
    } },
    // Open and easy: five round petals.
    "pent major": { eye: 0.56, skin: "other", draw(c) {
      noStroke(); for (const l of c.limbs) { fill(l.home ? c.other : c.body); circle(...at(l.at, c.R * 0.62), c.R * 0.66 * (1 + 0.2 * l.e * l.w)); }
      solid(c.other); circle(0, 0, c.R * 0.76);
    } },
    // Tezeta means memory: a leaf for each note, with a smaller one inside it.
    tezeta: { eye: 0.5, draw(c) {
      const leaf = (l, far, wide) => { const tip = at(l.at, far); beginShape(); vertex(0, 0); quadraticVertex(...at(l.at - wide, far * 0.62), ...tip); quadraticVertex(...at(l.at + wide, far * 0.62), 0, 0); closeShape(); };
      for (const l of c.limbs) { solid(c.body, c.R * 0.04); leaf(l, l.far, 0.75); solid(c.other); leaf(l, l.far * 0.82, 0.38); }
      solid(c.body); circle(0, 0, c.R * 0.74);
    } },
    // A major scale that leans back: every arm swings the same way.
    mixolydian: { draw(c) {
      const curl = (l, colour, thick) => { noFill(); stroke(colour); strokeWeight(c.R * thick); bezier(0, 0, ...at(l.at - 0.5, c.R * 0.55), ...at(l.at - 0.35, l.far * 0.98), ...at(l.at + 0.12, l.far - c.R * 0.12)); };
      for (const l of c.limbs) curl(l, c.body, 0.24);
      noStroke(); fill(c.other); for (const l of c.limbs) circle(...at(l.at + 0.12, l.far - c.R * 0.12), c.R * 0.13 * (1 + l.e));
      solid(c.body); circle(0, 0, c.R * 0.98);
    } },
    // The one scale that is the same up as down: a cut stone with two matching halves, and two eyes.
    dorian: { eye: 0.44, pair: 0.27, draw(c) {
      const half = (list, colour) => { solid(colour, c.R * 0.06); beginShape(); vertex(0, 0); for (const l of list) vertex(...at(l.at, l.far * 0.95)); vertex(0, c.R * 0.8); closeShape(); };
      half(c.limbs.filter((l) => l.n < 6), c.body); half([c.limbs[0], ...c.limbs.filter((l) => l.n > 6).reverse()], c.other);
    } },
    // Sturdy: five thick legs with feet.
    "pent minor": { eye: 0.5, draw(c) {
      for (const l of c.limbs) { stroke(c.body); strokeWeight(c.R * 0.36); line(0, 0, ...at(l.at, l.far - c.R * 0.2)); noStroke(); fill(c.other); circle(...at(l.at, l.far - c.R * 0.18), c.R * 0.36 * (1 + 0.25 * l.e)); }
      solid(c.body); circle(0, 0, c.R * 0.86);
    } },
    // It wavers: three strings one inside the other, never quite still.
    blues: { hollow: true, draw(c) { noFill(); for (let j = 0; j < 3; j++) { stroke(j === 1 ? c.ink : j ? c.other : c.body); strokeWeight(c.R * (0.075 - j * 0.012)); softly(c, 1 - j * 0.2, 0, (i) => (0.012 + 0.04 * c.all * Math.cos(c.t / 22 + j)) * Math.sin(i * 0.36 + j * 2)); } } },
    // Sparse and uneasy: folded paper, all points and gaps.
    iwato: { draw(c) {
      const n = c.limbs.length, tip = (i) => at(c.limbs[(i + n) % n].at, c.limbs[(i + n) % n].far);
      const fold = (i) => { const a = c.limbs[i].rest, b = c.limbs[(i + 1) % n].rest + (i === n - 1 ? Math.PI * 2 : 0); return at((a + b) / 2, c.R * (0.62 - 0.08 * Math.min(4, b - a))); };
      for (let i = 0; i < n; i++) { solid(c.body, 1); triangle(0, 0, ...tip(i), ...fold(i)); solid(c.other, 1); triangle(0, 0, ...tip(i), ...fold((i + n - 1) % n)); }
    } },
    // One note after another in its own colour.
    prism: { draw(c) {
      c.limbs.forEach((l, i) => { solid(c.hue(i)); triangle(...at(l.at, l.far), ...at(l.at - 0.36, c.R * 0.46), ...at(l.at + 0.36, c.R * 0.46)); });
      solid(c.body); circle(0, 0, c.R * 0.96);
    } },
    // Heat and edges: two layers of ruffle.
    flamenco: { draw(c) { const ruffle = (i) => 0.055 * (Math.abs((i % 10) - 5) / 2.5 - 1); solid(c.other, c.R * 0.02); softly(c, 0.98, 0, ruffle); solid(c.body, c.R * 0.02); softly(c, 0.76, 0, (i) => ruffle(i + 5)); } },
    // Its notes huddle in twos and threes: thin legs with beads on, bunched together.
    ambassel: { draw(c) {
      for (const l of c.limbs) {
        const far = l.far * 0.94, [x, y] = at(l.at, far);
        noFill(); stroke(c.body); strokeWeight(c.R * 0.1); bezier(0, 0, ...at(l.rest, far * 0.5), ...at(l.rest, far * 0.7), x, y);
        noStroke(); fill(l.home ? c.other : c.ink); circle(x, y, c.R * (l.home ? 0.3 : 0.2) * (1 + 0.5 * l.e));
      }
      solid(c.body); circle(0, 0, c.R * 1.02);
    } },
    // Sad: whatever way a limb goes, the drop at the end of it hangs down.
    "tezeta minor": { eye: 0.58, draw(c) {
      for (const l of c.limbs) {
        const [x, y] = at(l.at, l.far - c.R * 0.08), k = c.R * 0.125 * (1 + 0.3 * l.e);
        noFill(); stroke(c.body); strokeWeight(c.R * 0.08); line(0, 0, x, y - k * 1.2);
        solid(c.other); beginShape(); vertex(x, y - k * 1.7); bezierVertex(x + k * 0.5, y - k * 0.7, x + k, y - k * 0.3, x + k, y + k * 0.35); bezierVertex(x + k, y + k * 1.6, x - k, y + k * 1.6, x - k, y + k * 0.35); bezierVertex(x - k, y - k * 0.3, x - k * 0.5, y - k * 0.7, x, y - k * 1.7); closeShape();
      }
      solid(c.body); circle(0, 0, c.R * 0.9);
    } },
  };
  function drawBeing(on, being, x, y, room) {
    g = on;
    const look = LOOKS[being.name], t = millis(), grown = calm ? 1 : 1 - Math.exp(-(t - being.born) / 70), R = room * 0.44 * grown;
    // Each limb: how much it is shaking now, and which way.
    const limbs = being.limbs.map((l) => {
      const age = (t - l.hit) / 1000, e = calm ? (age < 0.5 ? 0.4 : 0) : Math.exp(-age * 2.6), w = calm ? 1 : Math.cos(age * (15 + l.n * 1.4));
      return { ...l, e, w, rest: l.at, at: l.at + 0.12 * e * w, far: ((l.home ? 1 : 0.84) + 0.16 * e * w) * R };
    });
    const all = Math.min(1, limbs.reduce((a, l) => a + l.e, 0));
    const c = { limbs, R, all, t, ink: theme().fg, ground: theme().bg, hue: (n) => fieldColour(being.colour + n), body: fieldColour(being.colour), other: fieldColour(being.colour + 2) };
    g.save(); g.translate(x, y); g.rotate(calm ? 0 : being.side * 0.09 * all * Math.cos((t - Math.max(...being.limbs.map((l) => l.hit), 0)) / 90));
    g.lineJoin = g.lineCap = "round";
    look.draw(c);
    // The eye: it looks to where the note was played, and its lid comes down as the scale gets darker.
    const E = R * (look.eye || 0.62), up = being.look ? constrain((being.look - y) / (innerHeight * 0.5), -1, 1) : -0.3, lid = constrain(being.lid - 0.25 * all, 0, 1);
    for (const side of look.pair ? [-1, 1] : [0]) {
      const ex = side * (look.pair || 0) * R, skin = look.hollow ? c.ground : side < 0 ? c.other : look.skin === "other" ? c.other : c.body;
      noStroke(); fill(c.ink); circle(ex, 0, E);
      fill(c.ground); circle(ex + E * 0.05, up * E * 0.12 + lid * E * 0.16, E * 0.44);
      if (lid > 0.02) { const h = Math.acos(constrain(1 - 2 * lid, -1, 1)); fill(skin); chord(ex, 0, E * 1.06, -HALF_PI - h, -HALF_PI + h); if (look.hollow) { noFill(); stroke(c.ink); strokeWeight(R * 0.035); circle(ex, 0, E); } }
    }
    g.restore();
  }

  function mount({ button, start, choose }) {
    // The pop-up is a native popover: a tap outside or Escape closes it. It stays open while you try one scale after another.
    const panel = document.createElement("div"), all = Scales.LIST; let being = { limbs: [], look: 0 }, scale;
    Object.assign(panel, { className: "picker", id: button.id + "-picker", popover: "auto" });
    const label = document.createElement("span"); button.replaceChildren(label);
    panel.setAttribute("role", "radiogroup"); panel.setAttribute("aria-label", "scales");
    panel.innerHTML = all.map((s) => `<button type="button" role="radio" data-name="${s.name}">${s.name}</button>`).join("");
    button.after(panel); button.classList.add("who"); button.setAttribute("popovertarget", panel.id); button.setAttribute("aria-description", "The scale. Press to choose another.");
    const chosen = () => panel.querySelector('[aria-checked="true"]'), isOpen = () => panel.matches(":popover-open");

    function set(name) {
      scale = Scales.named(name); being = creature(scale, being.look); label.textContent = name;
      for (const b of panel.children) { const on = b.dataset.name === name; b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; }
    }
    function pick(name) { set(name); choose(scale); }
    function turn(by) { const had = panel.contains(document.activeElement); pick(all[(all.indexOf(scale) + by + all.length) % all.length].name); if (had) chosen().focus(); if (isOpen()) chosen().scrollIntoView({ block: "nearest", inline: "nearest" }); }
    const newCanvas = () => Object.assign(document.createElement("canvas"), { ariaHidden: "true" });
    // A canvas S across, ready to draw on in page pixels.
    function sheet(c, S) { const d = Math.min(3, devicePixelRatio || 1), px = Math.round(S * d); if (c.width !== px) c.width = c.height = px; const on = c.getContext("2d"); on.setTransform(d, 0, 0, d, 0, 0); on.clearRect(0, 0, S, S); return on; }
    // The small ones sit still. Their canvases are made here, the first time, and not with the page: when p5 starts it goes
    // through every canvas there is, and in Safari that stops it dead if there are others than its own.
    function portraits() {
      for (const b of panel.children) {
        const c = b.querySelector("canvas") || b.insertBefore(newCanvas(), b.firstChild);
        drawBeing(sheet(c, SMALL), creature(Scales.named(b.dataset.name), 0, -1e9), SMALL / 2, SMALL / 2, SMALL);
      }
    }
    panel.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pick(b.dataset.name); });
    panel.addEventListener("beforetoggle", (e) => { if (e.newState === "open") portraits(); });
    panel.addEventListener("toggle", (e) => { if (e.newState === "open") chosen().scrollIntoView({ block: "nearest", inline: "center" }); });
    // Older iPhones do not close a pop-up when you tap beside it.
    window.addEventListener("pointerdown", (e) => { if (isOpen() && !e.target.closest(".picker, .who")) setTimeout(() => isOpen() && panel.hidePopover()); });
    panel.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation(); turn(by);
    });
    document.addEventListener("rk-field", () => { if (isOpen()) portraits(); });
    const own = window.p5 ? null : button.insertBefore(newCanvas(), label);   // no p5, no page canvas to borrow
    set(start);
    return {
      set, turn, get open() { return isOpen(); }, get scale() { return scale; },
      answer(note, y) {
        const n = Scales.step(note), limb = being.limbs.find((l) => Math.abs(l.n - n) < 0.02); if (!limb) return;
        limb.hit = millis(); being.side = -being.side; being.look = y;
      },
      draw() {
        const at = button.getBoundingClientRect(), room = parseFloat(getComputedStyle(button).minHeight);   // --room, in pixels
        if (!at.width) return;   // put away
        if (!own) { drawBeing(drawingContext, being, at.left + room / 2, at.top + at.height / 2, room); return; }
        const S = room * 1.2; own.style.width = own.style.height = S + "px";   // a little over, for a limb flung out
        const on = sheet(own, S), y = at.top + at.height / 2; on.translate(S / 2, S / 2 - y); drawBeing(on, being, 0, y, room);
      },
    };
  }
  return { mount };
})();
