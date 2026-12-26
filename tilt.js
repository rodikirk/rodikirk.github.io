// tilt: how far the phone leans, for any widget that wants it.
//
//   await Tilt.start()   call it from a tap: an iPhone asks the first time. Gives "on", "refused" or "silent" (no sensor)
//   Tilt.lean            degrees from standing straight up. 90 is flat on its back, less than 0 is tipped towards you
//   Tilt.speed           what that lean means for a tape or a clock: 1 is normal, 0 stopped, FASTEST at most. 1 while it is off
//   Tilt.stop()
//   Tilt.mount(tray, { tape, playing })
//                        puts the button at the end of a tray, on phones that have the sensor. tape: run all the sound at that
//                        speed (rk-sound's speed()); then count time with Tilt.lag, or rk.now(). playing: is anything running?
//   Tilt.lag             seconds the tape is behind the clock on the wall
//
// Any ordinary grip, from a little past upright to leaning well back, is normal speed. Laid further back it slows, to a
// stop just before it is flat; tipped towards you it speeds up. Both start gently at the edge.
// It goes by how much the screen faces the sky, so it reads the same with the phone upright or on its side.
const Tilt = (() => {
  const RAD = Math.PI / 180, FIRST = 1200;   // FIRST: how long to wait for a first reading, in ms
  const EASY = 52, UPRIGHT = -6, FLAT_AT = 80, OVER_AT = -45, FASTEST = 1.5, MOTOR = 0.07;   // degrees from upright; MOTOR: how slowly the tape answers, in seconds
  const beyond = (lean, from, to) => Math.max(0, Math.min(1, (lean - from) / (to - from))) ** 1.4;   // how far past an edge it is, 0 to 1
  let on = false, awake = null, first = null;
  const me = { can: "DeviceOrientationEvent" in window && navigator.maxTouchPoints > 0, lean: 0, get on() { return on; }, start, stop, mount, MOTOR,
    get speed() { return on ? 1 - beyond(me.lean, EASY, FLAT_AT) + (FASTEST - 1) * beyond(me.lean, UPRIGHT, OVER_AT) : 1; },
    get lag() { return typeof Audio === "object" && Audio.rk ? Audio.rk.lag : 0; } };
  function hear(e) {
    if (e.beta === null || e.gamma === null) return;
    me.lean = Math.asin(Math.max(-1, Math.min(1, Math.cos(e.beta * RAD) * Math.cos(e.gamma * RAD)))) / RAD;
    if (first) { first("on"); first = null; }
    moved();
  }
  // Nobody is touching the screen while they tilt, so ask for it to stay lit.
  async function light() { try { if (on && !document.hidden) awake = await navigator.wakeLock.request("screen"); if (!on) dark(); } catch (e) {} }
  function dark() { if (awake) awake.release().catch(() => {}); awake = null; }
  document.addEventListener("visibilitychange", light);
  async function start() {
    const ask = DeviceOrientationEvent.requestPermission;
    // Once it has said yes, that holds until the page is closed, whichever sketch you go to.
    try { if (ask && !window.tiltAllowed && (await ask.call(DeviceOrientationEvent)) !== "granted") return "refused"; window.tiltAllowed = true; } catch (e) { return "refused"; }
    addEventListener("deviceorientation", hear);
    const got = await new Promise((done) => { first = done; setTimeout(() => done("silent"), FIRST); });
    first = null; on = got === "on"; if (on) { window.tiltOn = true; light(); } else removeEventListener("deviceorientation", hear);
    return got;
  }
  function stop() { on = window.tiltOn = false; removeEventListener("deviceorientation", hear); dark(); moved(); }
  // window.tiltOn: it goes with you from sketch to sketch (place.js). A sketch with its own button starts it when this is true.
  document.addEventListener("place-leave", () => { const kept = window.tiltOn; stop(); window.tiltOn = kept; });

  let tray = null, button = null, note = null, clear = 0, sent = 1, still = false;   // tray: what mount() was told. sent: the speed the tape was last given
  function moved() {
    if (!tray) return;
    const to = me.speed;
    if (tray.tape && Audio.rk && to !== sent && (Math.abs(to - sent) > 0.002 || to === 0 || to === 1)) Audio.rk.speed(sent = to, MOTOR);
    if ((to === 0) !== still) { still = to === 0; if (still && tray.playing()) say("lift it up to play"); }
  }
  // A few words over the button, for a moment.
  function say(text) { note.textContent = text; clearTimeout(clear); clear = setTimeout(() => (note.textContent = ""), 3000); }
  async function press() {
    if (on) { stop(); say(""); }
    else { button.disabled = true; const got = await start(); button.disabled = false; if (on) moved(); say(got === "on" ? "lay it back to slow it" : got === "refused" ? "motion is turned off" : "no motion sensor"); }
    button.setAttribute("aria-pressed", on); button.textContent = on ? "tilt on" : "tilt"; button.classList.toggle("rk-dim", !on);
  }
  function mount(el, options) {
    if (!me.can) return;
    tray = { tape: false, playing: () => true, ...options };
    const box = document.createElement("div"); box.className = "tilt";
    box.innerHTML = '<button class="rk-small rk-dim" type="button" aria-pressed="false" aria-label="tilt the phone to change the speed">tilt</button><span class="rk-small" role="status"></span>';
    [button, note] = box.children; button.addEventListener("click", press); el.append(box); el.classList.add("tilts");
    if (window.tiltOn) press().then(() => { note.textContent = ""; });
  }
  return me;
})();
