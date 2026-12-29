// The waveforms, drawn the way the amen page draws its break: one string to a line, and every sound is a way for the string to move. It starts
// hard, tapers away, and swells again when it is played. What each sound looks like is measured from the audio (strings-data.js).
// All three parts show the same stretch of the record at the same length, counted in 6/8: a long tick starts a bar, a short one its second half.
//   hands     soft round swings, a thick line        band       sawteeth that lean     original   amen's own zigzag
//   minimal   fine even waves, played by two strings a hair apart     orchestra   long bowed swells that come in gently
let EIGHTHS = 192; const BAR = 6;   // eighth notes in what is playing (record.js sets it: 64 beats, or a whole song), and in a bar
const still = matchMedia("(prefers-reduced-motion: reduce)");
// An eighth with no attack of its own is the tail of the sound before it, so they are drawn as one long sound.
const long = (cells) => {
  const out = []; cells.forEach(([at, loud, ring, fine, low, sharp], k) => { const p = out.at(-1); if (p && k % 24 && p.n < 5 && sharp < 36 && loud <= p.loud * 100 + 8 && low > 40 === p.low > 0.4) { p.n++; return; } out.push({ k, n: 1, at: at / 100, loud: loud / 100, ring: ring / 100, fine: fine / 100, low: low / 100 }); });
  return Object.assign(out, { of: cells.map((_, k) => out.findLastIndex((s) => s.k <= k)) });
};
const SOUNDS = SONGS.map((s) => Object.fromEntries(Object.entries(s.waves).map(([part, styles]) => [part, styles.map(long)])));
const tri = (v) => 1 - 4 * Math.abs(mod(v, 1) - 0.5), saw = (v) => { const u = mod(v, 1); return u < 0.18 ? -1 + (u / 0.18) * 2 : 1 - ((u - 0.18) / 0.82) * 2; }, swing = (v) => Math.sin(v * Math.PI * 2);
const kindOf = (s, part) => (s.low > 0.45 ? "low" : part === "melody" ? "tone" : s.fine > 0.72 ? "tick" : "skin");
const KIND = { low: { teeth: 2.1, gap: 20, tall: 1.25, thick: 10, fade: 2.1, shake: 26, life: 0.42 }, tone: { teeth: 4.5, gap: 11, tall: 1.1, thick: 5, fade: 1.7, shake: 44, life: 0.34 }, skin: { teeth: 5, gap: 9.5, tall: 1.15, thick: 5, fade: 2.7, shake: 60, life: 0.3 }, tick: { teeth: 5, gap: 8, tall: 0.95, thick: 3.4, fade: 5, shake: 90, life: 0.18 } };
// How far off its line the string is (-1 to 1), and how thick, u of the way through sound s, w pixels wide.
function sway(s, kind, st, u, w) {
  const d = KIND[kind], fade = d.fade * mix(1.5, 0.75, clamp(s.ring * 1.6, 0, 1)), env = Math.min(1, u * (st === ORCHESTRA ? 7 : 40)) * Math.exp(-u * fade) * Math.min(1, (1 - u) * 6);
  const slow = [0.8, 1, 1, 1.25, 0.6][st], n = Math.max(kind === "low" ? 1.2 : 2, Math.min(d.teeth * (0.7 + 0.6 * s.fine) * Math.sqrt(s.n) * slow, w / d.gap)), v = n * u ** 0.95;
  const y = (kind === "low" || st === HANDS || st === MINIMAL || st === ORCHESTRA ? swing(v) : st === BAND ? saw(v) : -tri(v + 0.25)) * d.tall * env;
  return [y, d.thick * Math.min(1, u * 9) * Math.exp(-u * fade * 0.8) * [1.35, 1.15, 1, 0.3, 1.1][st]];
}
// One string: points [x, y, thickness]. first: the eighth it starts on, count: how many it holds.
function trace(part, st, S, i, first, count, W, reach, heard, off) {
  const all = drawn(part, st), out = [], cw = W / count, r = S.roll[i], on = S.live && r && S.beat >= r.from, len = on ? ROLL[r.step] * 3 : 0, from = on ? r.from * 3 : 0, step = W < 420 ? 0.8 : 1.1;
  const base = 0.72, back = doing[i] < 0;
  for (let x = 0; x <= W; x += step) {
    const t = first + x / cw, look = on ? from + mod(t - from, len) : t, k = mod(Math.floor(look + 0.12), EIGHTHS), s = all[all.of[k]], lead = mod(look - s.k + 1, EIGHTHS) - 1, next = all[(all.of[k] + 1) % all.length], end = s.n + (next.at < 0 ? next.at : 0), u0 = (lead - s.at) / (end - s.at);
    let y = 0, w = 0;
    if (u0 >= 0 && u0 < 1 && (loop || s.loud > 0.015)) {
      const kind = kindOf(s, part), u = back ? 1 - u0 : u0, d = KIND[kind], since = S.live ? (back ? mod(s.k + end - heard, EIGHTHS) : mod(heard - (on ? from + Math.floor((heard - from) / len) * len : s.k + s.at), EIGHTHS)) * EIGHTH : 9;
      const e = since < d.life ? s.loud * (1 - since / d.life) ** 1.5 : 0, high = base + (1.12 - base) * e + (still.matches ? 0 : 0.12 * e * Math.cos(since * d.shake)), taper = on ? (1 - mod(t - from, len) / len) ** 0.35 : 1, [a, b] = sway(s, kind, st, Math.min(0.9999, u), cw * (end - s.at));
      const loud = 0.1 + 0.9 * Math.sqrt(s.loud); y = a * loud * high * taper; w = b * loud * (0.75 + 0.5 * e) * taper;
    }
    out.push([x, reach * Math.tanh(y * 1.15) + off(x), w]);
  }
  return out;
}
// Drawn as one line whose thickness changes, in as few strokes as will do.
function ink(g, points, colour, thin = 1.8, scale = 1) {
  const k = (w) => Math.round((thin + w * scale) * 2) / 2; g.strokeStyle = colour; g.lineJoin = g.lineCap = "round"; let at = -1;
  points.forEach(([x, y, w], i) => { if (k(w) !== at) { if (i) { g.lineTo(x, y); g.stroke(); } at = k(w); g.lineWidth = at; g.beginPath(); g.moveTo(x, y); } else g.lineTo(x, y); }); g.stroke();
}
// Where the part is being heard, in beats. A repeat goes round, and backwards runs away from where the record is.
function heardAt(S, i) { const r = S.roll[i], b = S.back[i]; if (doing[i] < 0 && b !== null && S.beat >= b) return loop ? 2 * b - S.beat : Math.max(0, 2 * b - S.beat); if (r && S.beat >= r.from) return r.from + mod(S.beat - r.from, ROLL[r.step]); return S.beat; }
const small = matchMedia("(max-width: 760px), (max-height: 500px)"), column = () => (small.matches ? 100 : 76);   // room on the right for solo and mute, which stand side by side on a phone (record.css)
function drawStrings(g, W, H, S) {
  const phone = W < 520 || H < 420, pad = phone ? 12 : 20, wide = W - pad - column(); let top = 0;
  rows(H, S).forEach((h, i) => {
    const p = PARTS[i], [a, b, f] = between(S.pos[i]), lines = h > 150 ? 2 : 1, per = 2 * BAR, page = per * lines, heard = heardAt(S, i) * 3, first = Math.floor(heard / page) * page, tall = h / lines, reach = tall * (phone ? 0.34 : 0.43), size = Math.min(1.25, tall / 90);
    const cut = W * (1 - f);   // the new style comes in from the right, as it does in the name
    for (const [st, x0, x1] of [[a, 0, cut], [b, cut, W]]) {
      if (x1 - x0 < 0.5) continue; const s = { ...STYLES[st] }; if (!sounding(i)) s.s = faint(s); g.save(); g.beginPath(); g.rect(x0, top, x1 - x0, h + 1); g.clip(); g.fillStyle = s.g; g.fillRect(x0, top, x1 - x0, h + 1); g.translate(pad, 0);
      for (let l = 0; l < lines; l++) {
        const mid = top + tall * (l + (phone ? 0.57 : 0.5)), gx = S.grab[i] * wide, by = -S.lift[i] * tall * 0.2, off = (x) => by * (x < gx ? x / Math.max(1, gx) : (wide - x) / Math.max(1, wide - gx));
        g.strokeStyle = s.s; g.lineCap = "round"; g.lineWidth = 1.5; for (let k = 0; k <= per; k += 3) { const x = (k / per) * wide, long = k % BAR === 0; g.beginPath(); g.moveTo(x, mid + tall * 0.47 - (long ? 10 : 5)); g.lineTo(x, mid + tall * 0.47); g.stroke(); }
        const pts = trace(p.name, st, S, i, first + l * per, per, wide, reach, heard, off), put = (q, dx, k) => q.map(([x, y, w]) => [x + dx, mid + off(x) + (y - off(x)) * k, w]);
        if (st === MINIMAL) ink(g, put(pts, wide * 0.007, 0.8), s.s, 1.25, 0);
        ink(g, put(pts, 0, 1), s.s, (phone ? 0.75 : 1) * [4, 3, 3, 2, 2.6][st], size);
      }
      if (S.live) { const bead = (at, full) => { const q = at - first; if (q < 0 || q >= page) return; const l = Math.floor(q / per), x = ((q % per) / per) * wide, y = top + tall * (l + (phone ? 0.57 : 0.5)); g.beginPath(); g.arc(x, y, full ? 7.5 : 6.5, 0, Math.PI * 2); g.fillStyle = full ? s.t : s.g; g.fill(); g.strokeStyle = full ? s.g : s.t; g.lineWidth = 2; g.stroke(); };
        if (doing[i]) bead(S.beat * 3, false); bead(heard, true); }
      if (phone) { g.fillStyle = s.t; g.font = "600 13px Archivo, Arial, sans-serif"; g.fillText(called(p.name, f > 0.5 ? b : a), 0, top + 17); }
      g.restore();
    }
    top += h;
  });
}
