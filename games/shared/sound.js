// sound: the rooms, the instruments and the small habits that make fifteen games sound made by hand.
// The standard is the sketches on rodikirk.com. Each game has its own room and a place in it for every part: near and dry, or far and wet.
// Several voices are the sketches' own (in c, roll, acid), so the games and the sketches are one family.
export const own = (id, category, body) => ({ format: "rk-sound-1", id: "g-" + id, name: id, category, ...body });
const kit = (id, gain, sendTo, pads, extra = {}) => own(id, "kit", { type: "kit", gain, voices: 10, fx: { sendTo }, pads, ...extra });

/* ---------- drums. Every pad has a place left to right and its own share of the room. ---------- */
const drum = (note, drum, pan = 0, send = 0, choke = 0) => ({ note, pan, send, choke, drum });
const hat = (nfreq, ndecay, level, metal = 0.8, metalHz = 620) => ({ noise: 0.4, nmode: "hp", nfreq, nq: 0.8, ndecay, metal, metalHz, level });
// club: the house and techno kit. A kick with a knock and a tail, hats with metal in them, a clap that leaves some of itself in the plate.
export const CLUB = kit("club", -6, "reverb", [
  drum(36, { tone: 1, f0: 245, f1: 49, sweep: 0.052, tdecay: 0.34, click: 0.6, drive: 0.42, noise: 0.12, nmode: "lp", nfreq: 3200, ndecay: 0.014, level: 0.74 }),
  drum(37, { tone: 0.8, wave: "tri", f0: 1150, f1: 1040, sweep: 0.004, tdecay: 0.024, tone2: 0.5, ratio2: 1.6, noise: 0.35, nmode: "hp", nfreq: 4000, ndecay: 0.012, click: 0.5, level: 1.1 }, -0.35, 0.22),
  drum(38, { tone: 0.6, f0: 330, f1: 205, sweep: 0.015, tdecay: 0.09, tone2: 0.3, ratio2: 1.5, noise: 0.9, nmode: "hp", nfreq: 1900, nq: 0.5, ndecay: 0.18, click: 0.2, drive: 0.25, level: 0.82 }, 0, 0.18),
  drum(39, { noise: 1, nmode: "bp", nfreq: 1250, nq: 1, bursts: 4, burstGap: 0.0095, burstDecay: 0.02, tailLevel: 0.7, ndecay: 0.2, level: 4.6 }, 0.06, 0.34),
  drum(42, hat(7600, 0.055, 8.4), 0.22, 0.04, 1), drum(46, hat(7000, 0.27, 6.8), 0.22, 0.08, 1),
  drum(45, { tone: 1, f0: 175, f1: 105, sweep: 0.05, tdecay: 0.26, click: 0.12, drive: 0.2, level: 0.9 }, -0.4, 0.25), drum(48, { tone: 1, f0: 265, f1: 165, sweep: 0.045, tdecay: 0.2, click: 0.15, drive: 0.2, level: 0.85 }, 0.4, 0.25),
  drum(49, { noise: 0.55, nmode: "hp", nfreq: 4200, nq: 0.6, ndecay: 1.7, metal: 0.55, metalHz: 440, level: 3.2 }, -0.25, 0.4), drum(51, { noise: 0.3, nmode: "hp", nfreq: 6400, nq: 0.6, ndecay: 0.5, metal: 0.8, metalHz: 480, level: 3.4 }, -0.3, 0.1),
  drum(70, { noise: 0.5, nmode: "bp", nfreq: 8200, nq: 0.8, ndecay: 0.05, attack: 0.012, level: 5 }, -0.42, 0.1, 2),
]);
// box: the long kick, the short snare and the ticking hats of an 808.
export const BOX = kit("box", -6, "reverb", [
  drum(36, { tone: 1, f0: 128, f1: 48, sweep: 0.028, tdecay: 0.62, click: 0.4, drive: 0.4, level: 0.76 }),
  drum(37, { tone: 0.9, wave: "tri", f0: 1720, f1: 1660, sweep: 0.003, tdecay: 0.03, tone2: 0.6, ratio2: 1.48, click: 0.4, level: 0.7 }, -0.3, 0.2),
  drum(38, { tone: 0.7, f0: 245, f1: 180, sweep: 0.012, tdecay: 0.12, tone2: 0.45, ratio2: 1.8, noise: 0.75, nmode: "hp", nfreq: 2600, nq: 0.5, ndecay: 0.13, click: 0.25, drive: 0.15, level: 0.95 }, 0, 0.2),
  drum(39, { noise: 1, nmode: "bp", nfreq: 1080, nq: 1.3, bursts: 3, burstGap: 0.011, burstDecay: 0.02, tailLevel: 0.85, ndecay: 0.26, level: 3.9 }, 0.05, 0.32),
  drum(42, hat(8200, 0.045, 9, 1, 540), 0.25, 0.03, 1), drum(46, hat(7600, 0.34, 6, 1, 540), 0.25, 0.08, 1),
  drum(49, { noise: 0.4, nmode: "hp", nfreq: 5000, nq: 0.6, ndecay: 1.6, metal: 0.8, metalHz: 410, level: 2.4 }, -0.25, 0.4), drum(56, { tone: 0.8, wave: "tri", f0: 562, f1: 560, sweep: 0.002, tdecay: 0.16, tone2: 0.8, ratio2: 1.505, click: 0.2, level: 0.4 }, -0.35, 0.18),
]);
// skin: hands on wood and hide, for the claves. The kick is a low open drum and the hat is a shaker full of seeds.
export const SKIN = kit("skin", -5, "room", [
  drum(36, { tone: 1, f0: 118, f1: 72, sweep: 0.03, tdecay: 0.34, noise: 0.14, nmode: "lp", nfreq: 900, ndecay: 0.03, click: 0.2, level: 0.8 }, -0.1, 0.3),
  drum(37, { tone: 1, f0: 2480, f1: 2440, sweep: 0.002, tdecay: 0.05, tone2: 0.35, ratio2: 1.52, click: 0.35, level: 0.62 }, 0.18, 0.45), drum(42, { noise: 0.7, nmode: "bp", nfreq: 6800, nq: 0.7, ndecay: 0.06, attack: 0.014, level: 4.4 }, -0.3, 0.2, 2),
  drum(70, { noise: 0.7, nmode: "bp", nfreq: 5600, nq: 0.7, ndecay: 0.07, attack: 0.016, level: 4.2 }, -0.3, 0.2, 2), drum(49, { noise: 0.5, nmode: "bp", nfreq: 5200, nq: 0.5, ndecay: 0.9, attack: 0.05, level: 1.8 }, 0.2, 0.5),
]);

// riddim: a small dry studio in Kingston. A soft round kick, a rim like a stick on wood, a pair of timbales.
export const RIDDIM = kit("riddim", -5, "reverb", [
  drum(36, { tone: 1, f0: 150, f1: 52, sweep: 0.03, tdecay: 0.3, noise: 0.16, nmode: "lp", nfreq: 1500, ndecay: 0.02, click: 0.25, drive: 0.3, level: 0.85 }),
  drum(37, { tone: 0.9, wave: "tri", f0: 980, f1: 900, sweep: 0.004, tdecay: 0.04, tone2: 0.5, ratio2: 1.71, noise: 0.5, nmode: "bp", nfreq: 3200, nq: 1, ndecay: 0.02, click: 0.5, drive: 0.2, level: 1 }, -0.12, 0.2),
  drum(38, { tone: 0.7, f0: 340, f1: 240, sweep: 0.012, tdecay: 0.1, tone2: 0.4, ratio2: 1.6, noise: 0.8, nmode: "bp", nfreq: 2600, nq: 0.6, ndecay: 0.14, click: 0.3, drive: 0.3, level: 0.95 }, 0, 0.25),
  drum(42, { noise: 0.6, nmode: "hp", nfreq: 7800, nq: 0.8, ndecay: 0.05, metal: 0.5, metalHz: 580, level: 7.5 }, 0.25, 0.03, 1), drum(46, { noise: 0.6, nmode: "hp", nfreq: 7000, nq: 0.8, ndecay: 0.22, metal: 0.5, metalHz: 580, level: 5.5 }, 0.25, 0.08, 1),
  drum(48, { tone: 1, wave: "tri", f0: 470, f1: 430, sweep: 0.01, tdecay: 0.16, tone2: 0.55, ratio2: 1.52, click: 0.5, drive: 0.2, level: 0.8 }, 0.35, 0.3), drum(45, { tone: 1, wave: "tri", f0: 330, f1: 300, sweep: 0.01, tdecay: 0.2, tone2: 0.55, ratio2: 1.52, click: 0.5, drive: 0.2, level: 0.8 }, -0.35, 0.3),
  drum(49, { noise: 0.6, nmode: "hp", nfreq: 3800, nq: 0.6, ndecay: 1.5, metal: 0.4, metalHz: 420, level: 2.6 }, -0.2, 0.35),
]);

/* ---------- keys and plucked things ---------- */
export const KEYS = own("keys", "keys", { type: "fm", gain: -13, voices: 12, fm: { ratio1: 1, ratio2: 1, m21: 1.7, decay1: 4.5, decay2: 1.6, ratio3: 1, ratio4: 14, m43: 0.9, out3: 0.55, decay3: 3.5, decay4: 0.3, attack: 0.002, release: 0.28, detune: 4, drift: 0.12, velMod: 0.8, keyScale: 0.45, vel: 0.65, level: 0.5 } });
export const DUSTY = own("dusty", "keys", { type: "fm", gain: -13, voices: 12, fm: { ratio1: 1, ratio2: 1, m21: 1, decay1: 3.5, decay2: 0.9, ratio3: 1, ratio4: 3, m43: 0.5, out3: 0.4, decay3: 2.6, decay4: 0.35, attack: 0.005, release: 0.35, detune: 11, drift: 0.6, velMod: 0.6, keyScale: 0.5, vel: 0.6, level: 0.5 } });
export const GLASS = own("glass", "pad", { type: "fm", gain: -16, voices: 12, fm: { ratio1: 2, ratio2: 7, m21: 0.5, decay1: 6, sus1: 0.7, decay2: 3, sus2: 0.35, ratio3: 2, ratio4: 4, m43: 0.35, out3: 0.8, decay3: 6, sus3: 0.65, decay4: 4, sus4: 0.3, attack: 0.24, release: 1.6, detune: 9, drift: 0.3, velMod: 0.5, keyScale: 0.5, vel: 0.5, level: 0.4 } });
export const BELL = own("bell", "keys", { type: "fm", gain: -13, voices: 7, fm: { ratio1: 1, ratio2: 3.5, m21: 0.5, decay1: 2.6, decay2: 0.3, ratio3: 1, ratio4: 7, m43: 0.3, out3: 0.25, decay3: 2.2, decay4: 0.1, attack: 0.002, release: 1, detune: 3, drift: 0.1, velMod: 0.8, keyScale: 0.6, vel: 0.7, level: 0.5 } });
export const FELT = own("felt", "keys", { type: "additive", gain: -13, voices: 11, additive: { partials: [[1, 1, 1], [1.0012, 0.45, 0.8], [2.0016, 0.42, 0.55], [3.0054, 0.16, 0.36], [4.0128, 0.08, 0.26], [5.0249, 0.03, 0.2]], decay: 3, keyDecay: 0.4, a: 0.003, r: 0.35, damp: true, strike: 0.34, strikeHz: 600, strikeDecay: 0.03, velBright: 0.85, spread: 0.1, vel: 0.7, level: 0.5 } });
export const MARIMBA = own("marimba", "keys", { type: "additive", gain: -4, voices: 11, additive: { partials: [[1, 1, 1], [3.98, 0.16, 0.16], [2, 0.04, 0.4]], decay: 1.3, keyDecay: 0.5, a: 0.002, strike: 0.3, strikeHz: 520, strikeDecay: 0.022, velBright: 0.8, spread: 0.08, vel: 0.7, level: 0.5 } });
export const VIBES = own("vibes", "keys", { type: "synth", gain: -11, voices: 11, synth: { saw: 0, sine: 1, fmRatio: 4, fmAmt: 0, fmEnv: 0.5, fmVel: 0.6, fa: 0.001, fd: 0.16, fs: 0, fr: 0.1, filter: "off", a: 0.002, d: 2.4, s: 0, r: 0.5, lfoAmp: 0.18, lfoRate: 4.4, drift: 0.1, vel: 0.7, level: 0.5 } });
export const HARP = own("harp", "keys", { type: "synth", gain: -11, voices: 11, synth: { saw: 0, tri: 1, sine: 0.3, filter: "svf", cut: 800, res: 0.02, fenv: 2.6, fa: 0.001, fd: 0.1, fs: 0, fr: 0.1, key: 0.8, velCut: 0.8, a: 0.002, d: 1.5, s: 0, r: 0.4, drift: 0.12, vel: 0.7, level: 0.5 } });
export const NYLON = own("nylon", "keys", { type: "pluck", gain: 1, voices: 6, pluck: { decay: 3.2, bright: 0.2, pick: 0.25, damp: 0.3, keyDecay: 0.4, velBright: 0.6, vel: 0.7, level: 0.6 } });
// organ: the short, hollow organ of early house, a click at the front and a third overtone that sticks out.
export const ORGAN = own("organ", "keys", { type: "additive", gain: -14, voices: 12, additive: { partials: [[1, 1, 1, 0.7], [2, 0.55, 0.7, 0.35], [3, 0.62, 0.5, 0.2], [4, 0.2, 0.4, 0.08], [6, 0.16, 0.25, 0], [8, 0.1, 0.15, 0]], decay: 0.5, s: 0.7, keyDecay: 0, a: 0.002, r: 0.07, damp: true, strike: 0.16, strikeHz: 2600, strikeDecay: 0.008, velBright: 0.5, vel: 0.5, spread: 0.2, level: 0.5 } });
// dub: one chord of a dub techno record. Saws through a filter that shuts slowly; the echo does the rest.
export const DUB = own("dub", "stab", { type: "synth", gain: -12, voices: 10, synth: { saw: 1, pulse: 0.35, uni: 2, det: 11, spread: 0.8, filter: "ladder", cut: 330, res: 0.34, fenv: 2.5, fa: 0.002, fd: 0.24, fs: 0.05, key: 0.35, comp: 0.5, drive: 0.35, velCut: 1, a: 0.003, d: 0.4, s: 0.1, r: 0.18, drift: 0.4, vel: 0.6, level: 0.5 } });

/* ---------- basses ---------- */
export const FINGER = own("finger", "bass", { type: "pluck", gain: 0, voices: 3, pluck: { decay: 2.6, bright: 0.08, pick: 0.22, damp: 0.1, keyDecay: 0.4, velBright: 0.5, vel: 0.7, level: 0.8 }, fx: { lift: 1 } });
export const REESE = own("reese", "bass", { type: "synth", gain: -9, voices: 1, synth: { saw: 1, uni: 2, det: 16, spread: 0.15, sub: 0.7, filter: "ladder", cut: 260, res: 0.15, fenv: 0.8, fd: 0.5, fs: 0.4, key: 0.2, drive: 0.5, a: 0.006, d: 0.6, s: 0.85, r: 0.1, mono: true, glide: 0.05, drift: 0.3, vel: 0.5, level: 0.5 }, fx: { lift: 1 } });
// acid: the acid sketch's bass. tone is a 303's cutoff knob; squelch its resonance and how far the envelope opens it.
export const PLAIN = 0.7, ACCENT = 1;
export const acid = (id, tone, squelch, square = 0) => own(id, "bass", { type: "acid", voices: 1, gain: square ? 0.2 : -2, acid: { wave: square, cut: 314 * (2394 / 314) ** tone, res: 0.2 + 0.78 * squelch, env: 0.25 + 0.55 * squelch, decay: 0.35, accent: 0.8, accentDecay: 0.2, slide: 0.06, drive: 0.3, wow: 0.1, bass: 70 }, fx: { lift: 1 } });

/* ---------- held things ---------- */
// shruti: a box of reeds with a hand on the bellows. Nothing in it bends the pitch.
export const SHRUTI = own("shruti", "pad", { type: "additive", gain: -23, voices: 10, additive: { partials: [[1, 1, 1, 1], [2, 0.75, 1, 1], [3, 0.7, 1, 1], [4, 0.45, 1, 1], [5, 0.36, 1, 1], [6, 0.22, 1, 1], [7, 0.12, 1, 1], [8, 0.1, 1, 1], [1.0014, 0.5, 1, 1], [2.0022, 0.25, 1, 1]], s: 1, decay: 0.5, keyDecay: 0, a: 0.9, r: 1.2, damp: true, strike: 0, vibRate: 0.23, vibDepth: 0, trem: 0.16, velBright: 0.3, vel: 0.35, spread: 0.5, level: 0.5 } });
export const HISS = own("hiss", "pad", { type: "synth", gain: -14, voices: 2, synth: { saw: 0, noise: 1, filter: "off", a: 0.4, d: 0.1, s: 1, r: 0.03, drift: 0, vel: 0.2, level: 0.5 } });

/* ---------- places ---------- */
// The one room everything in a game shares: a tape echo in time with it, a plate that starts a moment late and leaves the lows out, and a small room.
export function room(rk, bpm, o = {}) {
  rk.master.tempo(bpm).delay({ sync: 0.75, feedback: 0.34, tone: 2200, pingpong: 0.6, level: 1, ...o.delay }).reverb({ size: 1, decay: 1.8, damp: 4800, predelay: 0.022, lowcut: 230, level: 1, ...o.reverb }).room({ size: 0.7, decay: 0.5, level: 1, ...o.room });
  rk.master.tape({ drive: 0.2, wow: 0, flutter: 0, ...o.tape }).compressor({ threshold: -14, ratio: 2, attack: 0.03, release: 0.22, makeup: 0, mix: 1, ...o.glue }).gain(o.level ?? 1);
}
// Give a strip a sound and its place. Everything is set every time, so nothing is left over from the last one.
// o: level, pan, lp or hp (Hz), res, sends { room, reverb, delay }, drive, lift, chorus, grit [Hz, bits], fx { lofi, glue, haze, resonator }
const SLOTS = ["lofi", "glue", "haze", "resonator"], worn = new WeakMap();
export function dress(rk, i, id, o = {}) {
  const at = rk.strip(i).use(typeof id === "string" ? id : id.id).glide(0.005).gain(o.level ?? 1).pan(o.pan || 0).mute(false).filter(o.lp ? "lp" : o.hp ? "hp" : "off", o.lp || o.hp || 1000, o.res || 0);
  at.sends({ reverb: 0, room: 0, delay: 0, ...o.sends }).chorus(o.chorus || 0).drive(o.drive || 0).lift(o.lift || 0).grit(...(o.grit || [0, 12]));
  if (!worn.has(rk)) worn.set(rk, {}); const now = worn.get(rk);
  SLOTS.forEach((name, slot) => { const key = i + ":" + slot, want = o.fx && o.fx[name] ? JSON.stringify(o.fx[name]) : ""; if ((now[key] || "") === want) return; now[key] = want; const box = at.insert(want ? name : null, undefined, slot); if (want) box.setAll(o.fx[name]); });
  return at;
}
// The kick pushes a strip down and it swells back, as a compressor keyed from the kick would do it.
export const pump = (rk, i, when, level, deep = 0.3, back = 0.16) => { rk.strip(i).glide(0.004, when).gain(level * deep, when).glide(back, when + 0.03).gain(level, when + 0.03); };
// A chord, bottom note first, rolled by a few milliseconds and leaning on the top.
export const chord = (rk, strip, root, ups, o) => ups.forEach((u, k) => rk.note({ strip, pitch: root + u, velocity: Math.min(1, (o.velocity || 0.6) * (k === ups.length - 1 ? 1.08 : 1)), duration: o.duration, when: o.when + k * (o.roll ?? 0.003), pan: ups.length > 2 ? (k / (ups.length - 1) - 0.5) * (o.wide ?? 0.5) : 0, ...(o.send != null ? { send: o.send } : {}) }));
