// tape-echo: a tape echo any sketch can send its sound to. It is one bus, shared by every strip that sends to it.
//
//   const echo = TapeEcho.on(rk);           once, when the sketch sets up its sound
//   echo.time(0.45);                        how far behind the repeats are, in seconds
//   const { dry, send } = echo.mix(0.4);    0 to 1, one control: how much echo there is, and with it how long it goes on
//   rk.strip(1).gain(dry).sends({ chain: send });
//   echo.wear(0.5);                         0 to 1: how much the tape wobbles
//
// It is the softcut idea: rk-sound's `head` plays a short loop of tape and records onto it at the same time. What it plays goes
// round again through a low cut, a high cut and the tape's saturation, so each repeat is thinner, darker and softer than the last.
// The loop never changes length. A new time is a new speed, reached slowly, so the repeats bend in pitch as they do on the machine.
// It takes the engine's send chain (place 0) and one of its eight reels.
const TapeEcho = (() => {
  const LOOP = 0.45, HOT = 2;   // the tape's length in seconds; and how hard the sound is pushed onto it (it comes back down by as much)
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function on(rk, { reel = 7, slot = 0 } = {}) {
    rk.reel(reel).alloc(LOOP, 2);   // the loop is the whole reel, so it has no join
    const head = rk.chain.insert("head", null, slot).setAll({
      reel, dry: 0, play: 1, rec: 1, length: LOOP, keep: 0, recLevel: HOT, level: 1 / HOT,
      drive: 0.45, cutoff: 5200, follow: 0.5, tone: 3800, low: 190, cross: 0.7, rateSlew: 0.35, feedback: 0, wow: 0.4, flutter: 0.3 });
    // Only what has changed is sent.
    const sent = {}, tell = (name, v) => { v = +v.toFixed(4); if (sent[name] !== v) { sent[name] = v; head.set(name, v); } };
    return {
      time(seconds) { tell("rate", LOOP / clamp(seconds, 0.1, 1.4)); return this; },
      wear(x) { tell("wow", 0.4 + 0.6 * clamp(x, 0, 1)); tell("flutter", 0.3 + 0.5 * clamp(x, 0, 1)); return this; },
      // The strip keeps all of its own sound for the first half, then gives some of it up. `send` allows for that: it is taken after the strip's gain.
      mix(x) { x = clamp(x, 0, 1); tell("feedback", 0.2 + 0.47 * x); const dry = 1 - 0.45 * clamp(2 * x - 1, 0, 1) ** 1.5; return { dry, send: (0.85 * x ** 1.2) / dry }; },
    };
  }
  return { on, LOOP };
})();
