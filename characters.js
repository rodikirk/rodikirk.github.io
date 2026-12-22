// characters: what each sound looks like, shared by shapes and pads. Drawn with p5, in the page's field of colour.
//   drawCharacter(k, t, shut, S)   one of them, t seconds after it was struck. k: { what, x, y, loud, side, life (ms), place }
//                                  what: a drum's name, or a note from 0 to 17 (under 6 the bass, under 12 the string, then the bars)
//                                  place: which note of the scale it is, if that is not what the page's above(what) says
//   lifeOf(what), reach(n), ROOM   how long it lasts, and the room it needs
// The page gives above(n): the nth note of its scale, in semitones above D.
//
// Nothing here is left to chance. For the notes:
//   which note     the shape and its manners, by its place in the scale. The first is home: round and calm. The second is a
//                  drop that nods back towards it. The third is a half moon that rocks. The fourth is a square that stamps
//                  from foot to foot. The fifth is a triangle that stands tall. Between those two, halfway round the octave,
//                  is an hourglass that cannot settle. The sixth is a clover that opens. The seventh wants to be somewhere
//                  else: a star that will not sit still. The same note is the same shape and colour in every octave.
//   which sound    what it is made of. The double bass is a solid body with its string cut through it. The nylon string is
//                  drawn in strings, which shake. The vibraphone is bars going round with its motor, pulsing as it does,
//                  and rings spreading into the room.
//   how high       size and speed: low is big and slow, high is small and quick, with more ripples or more bars.
//   how loud, now  how big it is at that moment. FALL is measured from each sound: the seconds it takes to drop 20 dB.
// The drums are ink with a little of one colour each, and move as they are made: the kick drops, the snare rattles, the
// hats fan out and fold. They are sized so that no two can cover each other, and they stand in front of the notes.
const FALL = { kick: 0.22, snare: 0.07, hat: 0.06, open: 0.31, shaker: 0.04, clap: 0.08, low: 0.16, high: 0.15,
  0: 1.01, 1: 0.92, 2: 0.85, 3: 0.79, 4: 0.71, 5: 0.68, 6: 0.77, 7: 0.68, 8: 0.71, 9: 0.65, 10: 0.73, 11: 0.6, 12: 1.61, 13: 1.6, 14: 1.57, 15: 1.59, 16: 1.41, 17: 1.41 };
const ROOM = { kick: 0.235, snare: 0.19, hat: 0.13, open: 0.19, shaker: 0.15, clap: 0.17, low: 0.19, high: 0.17 };   // half the space each drum takes, all its bits included
const SHUT = 90;                                             // ms for a sound that is cut off to close
const lifeOf = (what) => (DRUMMERS[what] ? 0.26 + FALL[what] * 1.7 : FALL[what] * 1.25);   // a drum is over before the eye has seen it, so it gets a little longer
const reach = (n) => 0.24 - 0.0062 * n;                      // half its height, as a share of the short side of the screen
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const noteColour = fieldColour;   // the five colours (theme.js)
const PLACES = [0.5, 2.5, 4.5, 5.5, 6.5, 7.5, 9.5];                        // up to where, in semitones, a note is home, a second, a third...
const placeOf = (n) => { const up = above(n) % 12, i = PLACES.findIndex((p) => up < p); return i < 0 ? 7 : i; };
const PAINT = [0, 3, 1, 2, 0, 3, 1, 4];                                    // each place's colour: never the same as its neighbour's

// The eight shapes, as points round an outline. Half their height is 1.
const STEPS = 120;
function outline(corners) {   // even steps along straight sides
  const n = corners.length, len = corners.map((c, i) => Math.hypot(corners[(i + 1) % n][0] - c[0], corners[(i + 1) % n][1] - c[1])), all = len.reduce((a, b) => a + b);
  return Array.from({ length: STEPS }, (_, k) => { let d = (k / STEPS) * all, i = 0; while (d > len[i]) d -= len[i++]; const a = corners[i], b = corners[(i + 1) % n], f = d / len[i]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; });
}
const around = (n, from, to, rad = () => 1) => Array.from({ length: n }, (_, i) => { const t = from + ((to - from) * i) / n; return [Math.cos(t) * rad(i), Math.sin(t) * rad(i)]; });
const FORMS = [
  outline(around(60, 0, 2 * Math.PI)),                                                             // home
  outline(Array.from({ length: 60 }, (_, i) => { const t = (i / 60) * 2 * Math.PI; return [Math.sin(t) * Math.sin(t / 2), -Math.cos(t)]; })),   // second
  outline([...around(30, 0, Math.PI), [-1, 0]].map(([x, y]) => [x * 1.15, y * 1.15 - 0.45])),      // third
  outline([[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]]),                          // fourth
  outline([[-0.85, -0.95], [0.85, -0.95], [0.32, 0], [0.85, 0.95], [-0.85, 0.95], [-0.32, 0]]),          // halfway
  outline([[0, -1.1], [1.05, 0.75], [-1.05, 0.75]]),                                              // fifth
  outline(around(60, 0, 2 * Math.PI, (i) => 0.82 + 0.24 * Math.cos((i / 60) * 8 * Math.PI))),       // sixth
  outline(around(10, -Math.PI / 2, 1.5 * Math.PI, (i) => (i % 2 ? 0.52 : 1.12))),                  // seventh
];
// How each one carries itself: lean, stretch, how far it steps, and where its bead sits. t is seconds, gone falls from 1 to 0.
const MANNERS = [
  (t, gone) => ({ wide: 1 + 0.07 * sin(t * 7) * gone, tall: 1 + 0.07 * sin(t * 7) * gone, bead: [0, 0] }),
  (t, gone, side) => ({ lean: side * 0.3 * (1 - cos(t * 9)) * gone, bead: [0, 0.3] }),
  (t, gone, side) => ({ lean: side * 0.55 * cos(t * 5.5) * gone, bead: [0, 0.12] }),
  (t, gone, side) => { const step = sin(t * 8), up = abs(step) * gone; return { lean: side * Math.sign(step) * 0.24 * up, y: -0.16 * up, bead: [side * Math.sign(step) * 0.4 * up, -0.35] }; },
  (t, gone, side) => ({ lean: side * 0.16 * sin(t * 23) * gone, tall: 1 + 0.16 * sin(t * 11) * gone, wide: 1 - 0.16 * sin(t * 11) * gone, bead: [0, 0.55 * cos(t * 11) * gone] }),
  (t, gone) => { const s = 1 + 0.28 * cos(t * 10) * gone; return { wide: 1 / s, tall: s, y: 0.75 * (1 - s), bead: [0, -0.25] }; },
  (t, gone, side) => { const s = 0.8 + 0.2 * (1 - gone) + 0.08 * sin(t * 8) * gone; return { lean: side * 0.8 * (1 - gone), wide: s, tall: s, bead: [0, 0] }; },
  (t, gone, side) => ({ lean: side * 2.4 * t, bead: [cos(t * 6 * side) * 0.34, sin(t * 6 * side) * 0.34] }),
];

const solid = (c) => { noStroke(); fill(c); };
const lines = (c, w) => { noFill(); stroke(c); strokeWeight(max(0.5, w)); };
const bead = (x, y, d, c) => { solid(c); circle(x, y, d); };
// Draws an outline at size R, with `shake(i)` pushing each point in or out.
function trace(form, R, shake = () => 0) { beginShape(); for (let i = 0; i < STEPS; i++) { const [x, y] = form[i], k = R * (1 + shake(i)); vertex(x * k, y * k); } endShape(CLOSE); }

function drawNote(n, t, level, S, side, place = placeOf(n)) {
  const form = FORMS[place], c = noteColour(PAINT[place]), ink = theme().fg, quick = 0.8 + n / 20, gone = Math.exp(-t * 2.4), up = min(1, t / (n < 12 ? 0.025 : 0.05));
  const m = { lean: 0, wide: 1, tall: 1, y: 0, ...MANNERS[place](t * quick, gone, side) }, R = S * reach(n) * 0.82 * up * (0.3 + 0.7 * Math.pow(level, 0.45));
  translate(0, m.y * R); rotate(m.lean); scale(m.wide, m.tall);
  if (n < 6) {
    // Double bass: a soft-cornered body that wobbles slowly, and the string through it.
    fill(c); stroke(c); strokeWeight(R * 0.16); strokeJoin(ROUND);
    trace(form, R * 0.92, (i) => 0.05 * gone * sin((i / STEPS) * TWO_PI * 2 + 0.6) * cos(t * 15 * quick));
    const swing = R * 0.2 * gone * cos(t * 24 * quick), [bx, by] = m.bead;
    lines(theme().bg, R * 0.045); const on = form.filter(([x]) => abs(x - bx) < 0.08).map(([, y]) => y), a = min(...on), b = max(...on); beginShape(); for (let i = 0; i <= 20; i++) { const y = a + ((b - a) * i) / 20; vertex(bx * R + swing * (1 - y * y), y * R); } endShape();
    bead(bx * R + swing * (1 - by * by), by * R, R * 0.2, ink);
  } else if (n < 12) {
    // Nylon: three strings bent into the shape, shaking in more and more ripples as the note goes up.
    for (let j = 0; j < 3; j++) {
      lines(c, S * 0.0085 * (1 - j * 0.22) * (0.5 + 0.5 * level));
      trace(form, R * 1.08 * (1 - j * 0.25), (i) => 0.13 * Math.pow(level, 0.8) * sin((i / STEPS) * TWO_PI * (n - 2)) * cos(t * (30 + n) + j * 0.9));
    }
    bead(m.bead[0] * R, m.bead[1] * R, R * 0.17, ink);
  } else {
    // Vibraphone: bars going round the shape, a pulse from the motor, and what spreads into the room.
    const bars = 12 + (n - 12) * 2, pulse = 1 - 0.15 * (0.5 - 0.5 * cos(t * TWO_PI * 5.2)), at = (i) => form[Math.floor((((i / bars + t * 0.07 * side) % 1) + 1) * STEPS) % STEPS];
    strokeCap(SQUARE);
    for (let i = 0; i < bars; i++) { const [x, y] = at(i); lines(c, S * 0.013 * pulse); line(x * R * 0.5, y * R * 0.5, x * R * 1.08 * pulse, y * R * 1.08 * pulse); }
    strokeCap(ROUND);
    for (let j = 1; j <= 3; j++) { const age = t - j * 0.13; if (age <= 0) continue; const far = 1.1 + age * 0.75; for (let i = 0; i < bars; i++) { const [x, y] = at(i + 0.5); bead(x * R * far, y * R * far, S * 0.016 * Math.exp(-age * 1.3) * Math.sqrt(level), c); } }
    bead(m.bead[0] * R, m.bead[1] * R, R * 0.2 * pulse, ink);
  }
}

// The drums. t is seconds, q how far through it is, shut goes from 0 to 1 when another sound cuts it off.
const shiver = (i, t) => sin(i * 12.9898 + Math.floor(t * 45) * 78.233);   // noise you can see: a new place every 45th of a second
function tuft(t, spread, long, S, ink, tint) {
  // Thin strokes growing from one bead: folded together, or fanned out.
  const n = 9; translate(0, long * 0.45);
  for (let i = 0; i < n; i++) {
    const a = -HALF_PI + (i / (n - 1) - 0.5) * spread, l = long * (0.8 + 0.2 * sin(((i + 0.5) / n) * PI)), x = cos(a) * l, y = sin(a) * l;
    lines(ink, S * 0.007); line(0, 0, x, y); bead(x, y, S * 0.019, i % 2 ? ink : tint);
  }
  bead(0, 0, S * 0.045, ink);
}
function tom(t, q, S, ink, tint, wide, hop) {
  // A barrel. Its skin rings, throws the bead up, and catches it again.
  const z = 1 - q ** 4, w = S * wide * z, h = w * 0.72, skin = w * 0.13 * cos(t * 55) * Math.exp(-t * 9), sink = w * 0.12 * Math.exp(-t * 14);
  solid(ink); beginShape(); vertex(-w / 2, h / 2); vertex(-w / 2, -h / 2 + sink); for (let i = 1; i < 12; i++) { const x = i / 6 - 1; vertex((x * w) / 2, -h / 2 + sink + skin * (1 - x * x)); } vertex(w / 2, -h / 2 + sink); vertex(w / 2, h / 2); endShape(CLOSE);
  rectMode(CORNER); solid(tint); rect(-w / 2, -h * 0.12, w, h * 0.3);
  bead(0, -h / 2 - w * 0.12 - w * hop * 4 * q * (1 - q), w * 0.17, ink);
}
const DRUMMERS = {
  // Heavy: the pitch drops, and so does it. It lands, spreads, and shakes the floor.
  kick(t, q, S, ink, tint) {
    const fall = Math.exp(-t * 16), land = Math.exp(-t * 9), z = 1 - q ** 3, r = S * (0.1 + 0.035 * (1 - fall)) * z, wide = 1 + 0.38 * land * (1 - fall * 0.7), tall = 1 / wide, y = -S * 0.07 * fall + r * (1 - tall);
    solid(ink); ellipse(0, y, r * 2 * wide, r * 2 * tall); bead(0, y + r * 0.12, r * 0.62, tint); bead(0, y + r * 0.12, r * 0.2, ink);
    lines(ink, S * 0.009 * (1 - q)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = r * 1.12 + S * 0.05 * (1 - Math.exp(-t * 9)) - i * S * 0.014; line(s * x, r - i * S * 0.018, s * (x + S * 0.03 * (1 - q)), r - i * S * 0.018); }
  },
  // Startled: a tight drum with its hair on end, and the wires rattling under it.
  snare(t, q, S, ink, tint) {
    const z = 1 - q ** 3, r = S * 0.1 * z; solid(ink);
    beginShape(); for (let i = 0; i < 44; i++) { const a = (i / 44) * TWO_PI, k = r * (i % 2 ? 1 + (0.5 + 0.3 * shiver(i, t)) * Math.exp(-t * 6) : 0.86); vertex(cos(a) * k, sin(a) * k); } endShape(CLOSE);
    bead(0, -r * 0.1, r * 0.62, tint); bead(0, -r * 0.1, r * 0.2, ink);
    lines(ink, S * 0.005); for (let j = 0; j < 4; j++) { beginShape(); for (let i = 0; i <= 14; i++) vertex((i / 7 - 1) * r * 1.5, r * (1.42 + j * 0.13) + S * 0.007 * shiver(i + j * 20, t) * (1 - q)); endShape(); }
  },
  // One little creature, two moods. Closed, it flicks and folds up at once.
  hat(t, q, S, ink, tint) { tuft(t, 0.95 * Math.exp(-t * 16) + 0.1, S * 0.17 * (1 - q ** 4), S, ink, tint); },
  // Open, it fans right out and shimmers, until something folds it.
  open(t, q, S, ink, tint, shut) { const z = 1 - q ** 4; tuft(t, (0.4 + 2.5 * (1 - Math.exp(-t * 22)) + 0.12 * shiver(3, t) * (1 - q)) * z * (1 - shut) + 0.1, S * (0.2 + 0.01 * shiver(5, t) * (1 - q)) * z * (1 - 0.4 * shut), S, ink, tint); },
  // A crowd in an egg, all rushing to one side and back.
  shaker(t, q, S, ink, tint) {
    const go = sin(t * 34) * (1 - q), z = 1 - q ** 4, w = S * 0.12 * z; rotate(-0.35 + go * 0.18); translate(go * S * 0.03, 0); lines(ink, S * 0.005); ellipse(0, 0, w * 2, w * 1.25);
    for (let i = 0; i < 22; i++) { const a = i * 2.39996, d = Math.sqrt(i / 22) * 0.72; bead(w * (cos(a) * d - go * 0.24 * (1 + sin(i * 5))), w * 0.6 * sin(a) * d, S * 0.016 * z, i % 3 ? ink : tint); }
  },
  // Two hands. They meet three times, as the sound does, and the last one throws sparks.
  clap(t, q, S, ink, tint) {
    const beat = min(2.99, t / 0.055), apart = t < 0.165 ? 1 - (beat % 1) : 0, z = 1 - q ** 4, h = S * 0.19 * z, gap = S * (0.006 + 0.035 * apart); rotate(0.18);
    solid(ink); arc(-gap, 0, h * 0.95, h, HALF_PI, PI + HALF_PI, CHORD); solid(tint); arc(gap, 0, h * 0.95, h, -HALF_PI, HALF_PI, CHORD);
    lines(ink, S * 0.007 * (1 - q)); const out = S * 0.05 * (1 - Math.exp(-max(0, t - 0.11) * 14)); if (t > 0.11) for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) { const a = i * 0.32, y = s * h * 0.6; line(sin(a) * out * 0.4, y + s * cos(a) * out * 0.4, sin(a) * (out + S * 0.015), y + s * cos(a) * (out + S * 0.015)); }
  },
  // Brothers. The big one hardly moves, the small one hops.
  low(t, q, S, ink, tint) { tom(t, q, S, ink, tint, 0.27, 0.28); },
  high(t, q, S, ink, tint) { translate(0, -S * 0.03 * sin(min(1, q * 1.6) * PI)); tom(t, q, S, ink, tint, 0.19, 0.5); },
};
// Which of the five colours each drum has a little of. The two hats are one creature, so they share.
const TINT = { kick: 3, snare: 1, hat: 0, open: 0, shaker: 2, clap: 0, low: 4, high: 1 };
function drawCharacter(k, t, shut, S) {
  const drum = DRUMMERS[k.what]; push(); translate(k.x, k.y);
  if (calm.matches) t = 0.1;   // no movement: it shows, then is gone
  const q = min(1, (t * 1000) / k.life); scale(k.loud * (k.what === "open" ? 1 : 1 - shut));
  if (drum) drum(t, q, S, theme().fg, noteColour(TINT[k.what]), shut);
  else drawNote(k.what, t, Math.pow(10, -t / FALL[k.what]) * (1 - q ** 5), S, k.side, k.place);
  pop();
}
