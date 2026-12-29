// A big spring reverb, the kind bolted into the bottom of a guitar amp: four long springs, two to a side.
//   const spring = Spring.on(ctx);   spring.into is the node to send to    spring.kick(0.8) is a knock on the box, 0 to 1
// What makes a spring sound like a spring is that low notes run along it faster than high ones, so every echo comes back as a chirp, "pyew", that smears a
// little more each time. Here that is a chain of all-pass filters inside an echo (the model in Välimäki, Parker and Abel, 2010), worked out once as an
// impulse response and played by the browser's own convolver, so it costs little and needs no secure page.
const Spring = (() => {
  const SIZE = 18, TAIL = 5.2;                          // 2^18 samples to work in; seconds kept
  const SPRINGS = [[[0.041, 5.4, 74, 0.85], [0.0563, 5.9, 92, 0.88]], [[0.0467, 5.6, 82, 0.86], [0.0631, 6.1, 88, 0.89]]];   // left and right: one way in seconds, stretch at 48 kHz, filters, how much comes back
  function fft(re, im) {                                // in place, and the inverse once the caller has swapped the two
    const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, c = new Float64Array(h), s = new Float64Array(h); for (let k = 0; k < h; k++) { c[k] = Math.cos((-2 * Math.PI * k) / len); s[k] = Math.sin((-2 * Math.PI * k) / len); }
      for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, x = re[b] * c[k] - im[b] * s[k], y = re[b] * s[k] + im[b] * c[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
  }
  // One side: the sum of its springs, as a spectrum, turned into sound.
  function side(rate, springs) {
    const n = 1 << SIZE, re = new Float64Array(n), im = new Float64Array(n), a = 0.62;
    for (let k = 1; k < n / 2; k++) {
      const f = (k * rate) / n, w = (2 * Math.PI * k) / n; let R = 0, I = 0;
      const low = 1 / Math.sqrt(1 + (f / 4300) ** 14) * Math.min(1, (f / 95) ** 2), high = Math.min(1, (f / 3600) ** 4) / (1 + (f / 8200) ** 6);
      for (const [way, stretch, count, back] of springs) for (const [body, d, m, g, damp] of [[low, way, count, back, 11000], [high * 0.16, way * 0.62, 24, back * 0.72, 9000]]) {
        if (body < 1e-5) continue; const t = w * (stretch * rate) / 48000, turn = -t + 2 * Math.atan2(a * Math.sin(t), 1 + a * Math.cos(t)), once = m * turn - w * d * rate, keep = g * Math.exp(-f / damp);
        const c = 1 - keep * Math.cos(2 * once), s = -keep * Math.sin(2 * once), q = body / (c * c + s * s), x = Math.cos(once), y = Math.sin(once); R += q * (x * c + y * s); I += q * (y * c - x * s);
      }
      re[k] = re[n - k] = R; im[k] = I; im[n - k] = -I;
    }
    fft(im, re); const len = Math.round(TAIL * rate), out = new Float32Array(len); let e = 0; for (let i = 0; i < len; i++) { out[i] = re[i] * Math.min(1, (len - i) / (0.8 * rate)); e += out[i] * out[i]; } const by = 1 / Math.sqrt(e); for (let i = 0; i < len; i++) out[i] *= by; return out;
  }
  function on(ctx, { level = 0.32 } = {}) {
    const into = ctx.createGain(), cut = ctx.createBiquadFilter(), push = ctx.createWaveShaper(), tank = ctx.createConvolver(), out = ctx.createGain(), curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) curve[i] = Math.tanh(((i - 512) / 512) * 2.2) / 2.2 * 1.25; push.curve = curve; cut.type = "highpass"; cut.frequency.value = 120; out.gain.value = level; tank.normalize = false;
    const ir = ctx.createBuffer(2, Math.round(TAIL * ctx.sampleRate), ctx.sampleRate); SPRINGS.forEach((s, c) => ir.copyToChannel(side(ctx.sampleRate, s), c)); tank.buffer = ir; into.connect(cut).connect(push).connect(tank).connect(out).connect(ctx.destination);
    const knock = ctx.createBuffer(1, Math.round(0.09 * ctx.sampleRate), ctx.sampleRate), d = knock.getChannelData(0); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; low += (Math.random() * 2 - 1 - low) * 0.22; d[i] = (low * 1.5 * Math.exp(-t * 60) + Math.sin(2 * Math.PI * (70 + 160 * Math.exp(-t * 45)) * t) * Math.exp(-t * 38)) * Math.min(1, i / 40); }
    return { into, out, kick(v) { const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = knock; g.gain.value = 1.5 * Math.min(1, v); n.connect(g).connect(into); n.start(); } };
  }
  return { on, side, SPRINGS };
})();
