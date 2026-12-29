// The tail: what a repeat or a backwards turn leaves behind it. Only the repeated or turned sound goes in, and it rings on after you let go.
// It is the tape echo from fifths, a softcut-style head on a loop of tape (tape-echo.js, rk-sound). That needs a secure page. Anywhere else a plain
// delay with the same filters stands in.
//   const t = Tail.on(ctx, where it goes);   t.into is the node to send to   t.time(seconds) how far behind the repeats are
const Tail = {
  on(ctx, to) {
    const into = ctx.createGain(); let set = 0.3, time = () => {};
    const plain = () => {
      const d = ctx.createDelay(2), back = ctx.createGain(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(); low.type = "highpass"; low.frequency.value = 190; high.type = "lowpass"; high.frequency.value = 3800; back.gain.value = 0.43;
      into.connect(d); d.connect(low).connect(high).connect(back).connect(d); high.connect(to); time = (s) => d.delayTime.setTargetAtTime(s, ctx.currentTime, 0.12); time(set);
    };
    if (window.RKSound && ctx.audioWorklet) {
      RKSound.create({ context: ctx, strips: 1, destination: to }).then((rk) => {
        const tape = TapeEcho.on(rk); tape.mix(0.5); rk.master.sendTarget("chain").inputLevel(0); into.connect(rk.input(1)); time = (s) => tape.time(s); time(set); Tail.kind = "tape"; Tail.node = rk.node;
      }).catch((e) => { console.warn("tail: plain delay instead.", e.message); plain(); Tail.kind = "plain"; });
    } else { plain(); Tail.kind = "plain"; }
    return { into, time: (s) => { set = s; time(s); } };
  },
};
