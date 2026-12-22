// in-c-sounds: ten voices and the room they share. No clock or drawing.
//
// One band, not ten machines: struck bars, plucked strings and soft sustained sounds, spread over four octaves so
// eight can play at once and each still be heard. `octave` is where a voice sits; the pattern itself is never changed.
// Struck and plucked notes are left to ring. Sustained ones are held for at least `hold` seconds, so quick patterns
// melt into a chord. `cut` takes the scratch off a pick. `level` brings them all to the same loudness; test/levels.mjs measures it.
// `voices` is how many notes of a sound can overlap. rk-sound shares 24 between all the struck (additive) sounds and 16 between
// the plucked ones, and a note that finds none free is lost, so those add up to a little less. test/notes.mjs checks.
const InCSounds = (() => {
  const v = (name, octave, level, hold, sends, { cut, ...body }) => ({ name, octave, level, hold, sends, cut, patch: { format: "rk-sound-1", id: "in-c-" + name, name, category: "keys", ...body } });
  const RING = 0;   // hold: let it ring
  const VOICES = [
    // A big wooden bar over a tube. Low notes last longest.
    v("marimba", -1, 0.53, RING, { reverb: 0.2, room: 0.12, delay: 0.05 }, { type: "additive", gain: -4, voices: 10, additive: { partials: [[1, 1, 1], [3.98, 0.2, 0.22], [9.9, 0.05, 0.07], [2, 0.05, 0.5]], decay: 1.7, keyDecay: 0.55, a: 0.002, strike: 0.16, strikeHz: 900, strikeDecay: 0.014, velBright: 0.8, spread: 0.12, vel: 0.75, level: 0.5 } }),
    // A nylon string.
    v("nylon", 0, 1.09, RING, { reverb: 0.24, delay: 0.16 }, { type: "pluck", gain: 1, voices: 7, cut: 4800, pluck: { decay: 2.6, bright: 0.3, pick: 0.22, damp: 0, keyDecay: 0.5, velBright: 0.5, vel: 0.75, level: 0.6 } }),
    // An electric piano: one pair of sines for the body, one for the tine.
    v("keys", -1, 0.82, 0.45, { reverb: 0.2, delay: 0.08 }, { type: "fm", gain: -13, voices: 7, fm: { ratio1: 1, ratio2: 1, m21: 1.1, decay1: 4.5, decay2: 1.4, ratio3: 1, ratio4: 14, m43: 0.45, out3: 0.45, decay3: 3.5, decay4: 0.25, attack: 0.003, release: 0.4, detune: 4, drift: 0.2, velMod: 0.8, keyScale: 0.5, vel: 0.65, level: 0.5 }, fx: { chorus: 1 } }),
    // A metal bar over a tube, with the motor turning slowly.
    v("vibes", 0, 0.86, RING, { reverb: 0.3, delay: 0.1 }, { type: "additive", gain: -8, voices: 12, additive: { partials: [[1, 1, 1], [4, 0.16, 0.35], [10.1, 0.03, 0.08]], decay: 3.4, keyDecay: 0.4, a: 0.002, strike: 0.05, strikeHz: 1800, strikeDecay: 0.01, velBright: 0.8, vibRate: 4.2, trem: 0.28, spread: 0.2, vel: 0.75, level: 0.5 } }),
    // Two sines a hair apart that swell in and beat slowly.
    v("glass", 0, 0.69, 0.9, { reverb: 0.4, delay: 0.06 }, { type: "synth", gain: -12, voices: 14, synth: { saw: 0, sine: 1, tri: 0.14, filter: "off", uni: 2, det: 6, spread: 0.45, a: 0.09, d: 2.5, s: 0.65, r: 1.2, drift: 0.35, vel: 0.5, level: 0.4 }, fx: { chorus: 1 } }),
    // A struck bell with a long clear tail; the metal in it is gone in half a second.
    v("bell", 1, 0.88, RING, { reverb: 0.4, delay: 0.2 }, { type: "fm", gain: -12, voices: 9, fm: { ratio1: 1, ratio2: 3.5, m21: 0.7, decay1: 3.6, decay2: 1, ratio3: 4, ratio4: 11, m43: 0.4, out3: 0.12, decay3: 1.2, decay4: 0.2, attack: 0.002, release: 1.8, detune: 5, drift: 0.12, velMod: 0.8, keyScale: 0.6, vel: 0.7, level: 0.5 } }),
    // A few seconds of soft voices (see REEL), played as a drift of small overlapping pieces.
    v("cloud", -1, 1.13, 0.8, { reverb: 0.35 }, { type: "grain", voices: 8, grain: { reel: 0, position: 0.2, speed: 0.11, size: 0.28, density: 13, jitter: 0.12, densityJitter: 0.5, root: 60, spread: 0.5, detune: 7, over: 0.12, sub: 0, attack: 0.16, release: 1.1, cutoff: 3200, vel: 0.5, level: 0.6 } }),
    // Hollow wood: a folded sine through a gate that closes like a hand on the bar.
    v("wood", 0, 0.84, RING, { reverb: 0.22, room: 0.1, delay: 0.2 }, { type: "west", gain: -1.7, voices: 12, west: { fold: 0.16, foldEnv: 0.25, foldVel: 0.3, sym: 0.12, body: 0.45, fm: 0, fmRatio: 2, attack: 0.003, decay: 0.9, hold: 0, lpg: 1, tone: 60, res: 0.08, drift: 0.2, vel: 0.8, level: 0.5 } }),
    // Small bright strings.
    v("harp", 1, 2.16, RING, { reverb: 0.34, delay: 0.16 }, { type: "pluck", gain: 1, voices: 7, cut: 6000, pluck: { decay: 3, bright: 0.18, pick: 0.38, damp: 0, keyDecay: 0.45, velBright: 0.5, vel: 0.75, level: 0.6 } }),
    // Bowed strings a long way back.
    v("strings", -1, 1.15, 0.7, { reverb: 0.4 }, { type: "synth", gain: -16, voices: 10, synth: { saw: 1, filter: "ladder", cut: 750, res: 0.04, comp: 1, fenv: 0.8, fa: 0.35, fd: 1.5, fs: 0.7, fr: 0.9, key: 0.55, a: 0.13, d: 0.8, s: 0.9, r: 0.8, uni: 2, det: 7, spread: 0.4, lfoPitch: 5, lfoRate: 5, lfoDelay: 0.5, drift: 0.5, vel: 0.5, level: 0.5 }, fx: { chorus: 2 } }),
  ];
  // What cloud is made of: four seconds of a soft choir on C4. Each overtone sits a hair off true and swells in its own time.
  const REEL = () => {
    const rate = 24000, n = rate * 4, channels = [new Float32Array(n), new Float32Array(n)];
    channels.forEach((c, side) => { for (let h = 1; h <= 9; h++) {
      const level = 0.3 / Math.pow(h, 1.25) * (h % 2 ? 1 : 0.75), w = 2 * Math.PI * 261.6256 * h * (1 + (side ? 1 : -1) * 0.0007 * ((h * 5) % 3 - 1)) / rate, slow = 2 * Math.PI * (1 + (h * 3) % 4) / n;
      for (let i = 0; i < n; i++) c[i] += level * (0.65 + 0.35 * Math.sin(slow * i + h * 1.7 + side)) * Math.sin(w * i + h * 2.1);
    } });
    return { channels, sampleRate: rate };
  };
  // One room for everyone: a dotted-eighth tape echo that darkens, a long plate with its lows kept clear, a faint blur
  // behind it all, and warm tape over the top.
  function room(rk, bpm) {
    rk.master.tempo(bpm).delay({ sync: 0.75, feedback: 0.42, tone: 2200, pingpong: 0.7, level: 1 }).reverb({ size: 1.3, decay: 3.4, damp: 6200, predelay: 0.02, lowcut: 200, level: 1 });
    rk.master.tape({ drive: 0.4, wow: 0.08, flutter: 0.04 }).compressor({ threshold: -16, ratio: 2, attack: 0.03, release: 0.25, makeup: 0 });
    rk.master.insert("haze", undefined, 0).setAll({ mix: 0.12, time: 0.7, size: 1.8, diffusion: 0.75, feedback: 0.7, mod: 0.3, damp: 3600, low: 240 });
    return Promise.all([rk.reel(0).load(REEL()), ...VOICES.map((v) => rk.loadInstrument(v.patch))]);
  }
  const dress = (rk, strip, voice) => rk.strip(strip).use(voice.patch.id).filter(voice.cut ? "lp" : "off", voice.cut).sends({ delay: 0, reverb: 0, room: 0, ...voice.sends });
  // How one note is played: the first of a pattern leans, the beat a little, and nobody is a machine about it.
  function touch(voice, { pitch, k, beat, length }, spb, rand = Math.random) {
    const written = length * spb, soft = length < 0.4 && beat % 0.5 ? 0.09 : 0;
    return { pitch: pitch + 12 * voice.octave, velocity: 0.5 + (k === 0 ? 0.13 : 0) + (beat % 1 === 0 ? 0.08 : 0) - soft + rand() * 0.12, duration: voice.hold ? Math.max(voice.hold, written * 0.97) : Math.max(6, written), late: rand() * 0.012 };
  }
  return { VOICES, room, dress, touch };
})();
if (typeof module !== "undefined") module.exports = InCSounds;
