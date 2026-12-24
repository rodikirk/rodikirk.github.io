// tilt: how far the phone leans, for any widget that wants it.
//
//   await Tilt.start()   call it from a tap: an iPhone asks the first time. Gives "on", "refused" or "silent" (no sensor)
//   Tilt.lean            degrees from standing straight up. 90 is flat on its back, less than 0 is tipped towards you
//   Tilt.stop()
//
// It goes by how much the screen faces the sky, so it reads the same with the phone upright or on its side.
const Tilt = (() => {
  const RAD = Math.PI / 180, FIRST = 1200;   // FIRST: how long to wait for a first reading, in ms
  let on = false, awake = null, first = null;
  const me = { can: "DeviceOrientationEvent" in window && navigator.maxTouchPoints > 0, lean: 0, get on() { return on; }, start, stop };
  function hear(e) {
    if (e.beta === null || e.gamma === null) return;
    me.lean = Math.asin(Math.max(-1, Math.min(1, Math.cos(e.beta * RAD) * Math.cos(e.gamma * RAD)))) / RAD;
    if (first) { first("on"); first = null; }
  }
  // Nobody is touching the screen while they tilt, so ask for it to stay lit.
  async function light() { try { if (on && !document.hidden) awake = await navigator.wakeLock.request("screen"); if (!on) dark(); } catch (e) {} }
  function dark() { if (awake) awake.release().catch(() => {}); awake = null; }
  document.addEventListener("visibilitychange", light);
  async function start() {
    const ask = DeviceOrientationEvent.requestPermission;
    try { if (ask && (await ask.call(DeviceOrientationEvent)) !== "granted") return "refused"; } catch (e) { return "refused"; }
    addEventListener("deviceorientation", hear);
    const got = await new Promise((done) => { first = done; setTimeout(() => done("silent"), FIRST); });
    first = null; on = got === "on"; if (on) light(); else removeEventListener("deviceorientation", hear);
    return got;
  }
  function stop() { on = false; removeEventListener("deviceorientation", hear); dark(); }
  return me;
})();
