// The master bus: everything the record plays goes through it, the tail too. It lifts the level, holds the mixes together with a gentle compressor, and
// rounds off what is left over the top, so no mix of parts, repeats and tail can clip. Every style and the original get the same.
//   const into = Master.on(ctx)
const Master = {
  LIFT: 1.5, CEILING: 0.89,   // CEILING is -1 dB
  on(ctx) {
    const into = ctx.createGain(), glue = ctx.createDynamicsCompressor(), after = ctx.createGain(), top = ctx.createWaveShaper(), k = 0.6, c = Master.CEILING, n = 8193, curve = new Float32Array(n), reach = 2;
    glue.threshold.value = -16; glue.knee.value = 10; glue.ratio.value = 2; glue.attack.value = 0.012; glue.release.value = 0.22;
    // A straight line up to k, then a curve that levels out at the ceiling. The shaper's input runs from -1 to 1, so the sound is halved on the way in.
    for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * reach, a = Math.abs(x); curve[i] = a <= k ? x : Math.sign(x) * (k + (c - k) * Math.tanh((a - k) / (c - k))); }
    top.curve = curve; top.oversample = "2x"; into.gain.value = Master.LIFT; after.gain.value = 1 / reach; into.connect(glue).connect(after).connect(top).connect(ctx.destination); return into;
  },
};
