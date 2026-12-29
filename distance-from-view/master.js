// The master: the last thing all the sound goes through, record and spring alike. Rodi's own mixes are the yardstick, so it does little:
//   level    each song a little up or down, so that they are equally loud
//   middle   everything below about 130 Hz in the centre, whatever the versions do down there
//   glue     a slow, gentle compressor, so parts from different versions sit together
//   ceiling  a fast limiter, only for the peaks that three loud versions, or a spring at full pull, can add up to
//   const master = Master.on(ctx);   master.into is the node to send to    master.song(n) sets the level for song n, from 0
const Master = (() => {
  const LEVEL = [1.6, 5, 1.9];   // dB. Measured by takes/mixcheck.py over all combinations
  function on(ctx, to = ctx.destination) {
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; }, into = gain(1), split = ctx.createChannelSplitter(2), join = ctx.createChannelMerger(2), out = gain(1);
    into.channelCount = 2; into.channelCountMode = "explicit"; into.connect(split);
    const mid = gain(0.5), side = gain(1), l = gain(0.5), r = gain(-0.5), cut = ctx.createBiquadFilter(), flip = gain(-1); cut.type = "highpass"; cut.frequency.value = 130; cut.Q.value = -3;
    split.connect(mid, 0); split.connect(mid, 1); split.connect(l, 0); split.connect(r, 1); l.connect(side); r.connect(side); side.connect(cut); cut.connect(flip); mid.connect(join, 0, 0); mid.connect(join, 0, 1); cut.connect(join, 0, 0); flip.connect(join, 0, 1);
    const press = (thr, knee, ratio, a, b) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = thr; c.knee.value = knee; c.ratio.value = ratio; c.attack.value = a; c.release.value = b; const full = thr - thr / ratio; return [c, gain(10 ** ((0.6 * full) / 20))]; };   // the browser turns a compressor up by 0.6 of what it takes off a full-scale sound; the gain undoes that
    const [glue, g1] = press(-14, 8, 1.6, 0.03, 0.25), [guard, g2] = press(-2.5, 0, 20, 0.001, 0.09); join.connect(glue).connect(g1).connect(guard).connect(g2).connect(out).connect(to);
    return { into, out, glue, guard, song(n, t = 0.02) { const v = 10 ** (LEVEL[n] / 20); t ? into.gain.setTargetAtTime(v, ctx.currentTime, t) : (into.gain.value = v); } };
  }
  return { on, LEVEL };
})();
