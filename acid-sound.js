// acid-sound: the bass and the drums, as rk-sound instruments. No clock or drawing.
// The bass is rk-sound's acid voice: a 303's own kind of filter, its accent and its slide, as a saw or a square.
// A note played at ACCENT is accented, and a run of accents opens the filter further each time. A note that
// starts before the last one has ended slides to it: nothing is struck again and the filter keeps closing.
const AcidSound = (() => {
  const VOICES = ["saw", "square"], PLAIN = 0.7, ACCENT = 1;
  const NOTE = 0.58, SLIDE = 1.25;   // how much of its step a note lasts, as on a 303; one that slides runs on into the next
  const GAIN = { saw: -2, square: 0.2 };   // dB. The square is the louder of the two by about 1 LU, as it was before
  // tone and squelch are 0 to 1. tone is a 303's cutoff knob. squelch is its resonance, and how far the envelope
  // opens the filter. wander is -1 to 1 and moves the filter a little, as acid-test's does.
  // speed is the tape's: the filter opens and the envelopes run with it, as they would on a tape.
  const filter = (tone, squelch, wander = 0, speed = 1) => ({ cut: Math.max(40, 314 * (2394 / 314) ** tone * 2 ** (wander * 0.2) * speed), decay: Math.min(3, 0.35 / speed), accentDecay: Math.min(3, 0.2 / speed), slide: Math.min(0.5, 0.06 / speed), res: Math.min(1, 0.2 + 0.78 * squelch + wander * 0.03), env: 0.25 + 0.55 * squelch });
  const patch = (voice, tone, squelch) => ({ format: "rk-sound-1", id: `a-${voice}`, name: voice, category: "bass", type: "acid", voices: 1, gain: GAIN[voice],
    acid: { wave: voice === "square" ? 1 : 0, ...filter(tone, squelch), accent: 0.8, drive: 0.3, wow: 0.1, bass: 70 } });
  const KIT = { format: "rk-sound-1", id: "a-kit", name: "drums", category: "kit", type: "kit", voices: 12, gain: 1.5, pads: [
    { note: 36, drum: { tone: 1, f0: 230, f1: 47, sweep: 0.07, tdecay: 0.36, noise: 0.12, nmode: "lp", nfreq: 2400, nq: 0.7, ndecay: 0.012, vel: 1, level: 1 } },
    { note: 39, drum: { tone: 0, noise: 1, nmode: "bp", nfreq: 1500, nq: 0.9, bursts: 3, burstGap: 0.011, burstDecay: 0.022, tailLevel: 0.6, ndecay: 0.16, vel: 1, level: 0.75 } },
    { note: 42, drum: { tone: 0, noise: 0.5, nmode: "hp", nfreq: 8000, nq: 0.71, ndecay: 0.04, vel: 1, level: 0.6 } },
    { note: 46, drum: { tone: 0, noise: 0.5, nmode: "hp", nfreq: 7000, nq: 0.71, ndecay: 0.2, vel: 1, level: 0.7 } },
  ] };
  // What the drums do on step i of a bar: [pad, velocity].
  const drums = (i) => [i % 4 === 0 && [36, 0.95], i % 8 === 4 && [39, 0.55], i % 4 === 2 ? [46, 0.55] : [42, i % 2 ? 0.3 : 0.42]].filter(Boolean);
  return { VOICES, PLAIN, ACCENT, NOTE, SLIDE, filter, patch, KIT, drums };
})();
if (typeof module !== "undefined") module.exports = AcidSound;
