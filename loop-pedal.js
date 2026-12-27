// loop-pedal: record what you play, then add to it. Shapes and strings share it. The markup is in _pieces/<id>.html (.pedals), the layout in loop-pedal.css.
//
//   const pedal = LoopPedal.mount({ play, blocked, fromFirst })
//     play(what, wait)   the loop plays this again, `wait` seconds from now
//     blocked()          true while a press on the button should do nothing (the scales are open)
//     fromFirst          the loop starts at the first note, not at the press, for when the hand that presses is the hand that plays
//   pedal.record(what)   a hand played this. Kept only while recording
//   pedal.draw()         once a frame, last: plays what is due, and draws the loop beside the button
//   pedal.toggle()       stop the loop, or start it again from its first note
//   pedal.fill(list, s)  make a loop of [{ what, at }], s seconds long, and play it
//   pedal.on             there is a loop, or one is being recorded
//   pedal.moving         it is running, so the page must be drawn
//   pedal.recording      what you play now is kept. pedal.byKey: enter began it, not the button
//   pedal.beat(s)        the part of the loop nearest to s seconds that goes into it evenly, and when the next one is due: { every, wait }
//
// Press once to record, again to close the loop, then on and off to add to it. The word beside it stops it, and once it is
// stopped clears it. The page's own Enter does the same as the button, and backspace clears it.
const LoopPedal = { mount({ play, blocked = () => false, fromFirst = false }) {
  const AHEAD = 0.05, SHORTEST = 0.4, WIDE = 144;   // AHEAD: notes are sent this early with their exact time, so they do not wait for a frame
  const el = document.getElementById("loop"), wipe = document.getElementById("unloop"), touch = matchMedia("(pointer: coarse)");
  const seconds = () => performance.now() / 1000, moving = () => state === "rec" || state === "play" || state === "dub";
  let state, start, len, events, sent, byKey = false;   // state: off | rec | play | dub | rest (there is a loop, and it is stopped)
  function show() {
    const t = touch.matches;
    el.textContent = { off: t ? "loop" : "loop: enter", rec: t ? "● tap to close" : "● enter to close", play: t ? "tap to add" : "enter to add", dub: "● adding", rest: t ? "tap to play" : "enter to play" }[state];
    el.toggleAttribute("data-on", moving()); wipe.hidden = !len; wipe.textContent = state === "rest" ? "clear" : "stop";
  }
  function go(to) { state = to; show(); }
  function clear() { start = null; len = 0; events = []; sent = 0; go("off"); }
  function again() { start = seconds(); sent = start - 0.001; go("play"); }
  function press(key) {
    const t = seconds(), was = state;
    if (was === "off") { start = fromFirst ? null : t; go("rec"); }
    else if (was === "rec") { if (start === null) return clear(); len = Math.max(SHORTEST, t - start); sent = start + len - 0.001; go("play"); }
    else if (was === "rest") again();
    else go(was === "play" ? "dub" : "play");
    if (state === "rec" || state === "dub") byKey = key;
  }
  function toggle() { if (state === "rest") again(); else if (state === "rec") press(true); else if (len) go("rest"); }
  function fill(list, s) { events = list.map((e) => ({ ...e, from: 0 })); len = Math.max(SHORTEST, s); again(); }
  function record(what) {
    const t = seconds();
    if (state === "rec") { start ??= t; events.push({ what, at: t - start, from: 0 }); }
    else if (state === "dub") events.push({ what, at: (t - start) % len, from: t + len / 2 });   // from: it has just been heard, so not again until next time round
  }
  function run() {
    const t = seconds(), to = t + AHEAD, since = Math.max(sent, t - AHEAD);
    if (to <= since) return;
    for (const e of events) {
      const due = start + e.at + Math.ceil((since - start - e.at) / len) * len;
      if (due < to && due >= e.from) play(e.what, Math.max(0, due - t));
    }
    sent = to;
  }
  function beat(s) {
    if (!len || !moving()) return null;
    const every = len / Math.max(1, Math.round(len / s)), into = (seconds() - start) % every;
    return { every, wait: every - into };
  }
  function draw() {
    if (!len) return;
    if (moving()) run();
    const b = el.getBoundingClientRect(), x = b.right - WIDE, y = b.bottom - 6, c = drawingContext;
    c.save(); c.globalAlpha = moving() ? 1 : 0.45; c.fillStyle = theme().fg;
    if (moving()) c.fillRect(x, y - 1, WIDE * (((seconds() - start) % len) / len), 2);
    c.beginPath(); for (const e of events) { const at = x + WIDE * (e.at / len); c.moveTo(at + 1.5, y - 5); c.arc(at, y - 5, 1.5, 0, 7); } c.fill(); c.restore();
  }
  clear();
  touch.addEventListener("change", show);
  // The pedal goes down with the finger, not when it lifts, so the loop closes on the beat. A click with no finger is a keyboard or a screen reader.
  const unloop = () => (state === "rest" ? clear() : toggle());
  el.addEventListener("pointerdown", () => { if (!blocked()) press(false); });
  el.addEventListener("click", (e) => { if (!e.detail) press(true); });
  wipe.addEventListener("pointerdown", unloop);
  wipe.addEventListener("click", (e) => { if (!e.detail) unloop(); });
  for (const b of [el, wipe]) b.addEventListener("mousedown", (e) => e.preventDefault());   // a click leaves the keyboard with the page
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.key !== "Enter" && e.key !== "Backspace") || e.target.matches?.("input")) return;
    if (e.key === "Enter" && e.target.matches?.("button:focus-visible, a:focus-visible")) return;   // it presses what the keyboard is on
    e.preventDefault(); if (e.repeat) return;
    if (e.key === "Enter") press(true); else clear();
  });
  document.addEventListener("visibilitychange", () => { while (document.hidden && moving()) toggle(); });   // leave the page and the loop stops
  return { record, draw, toggle, fill, beat, get on() { return state !== "off"; }, get moving() { return moving(); }, get recording() { return state === "rec" || state === "dub"; }, get byKey() { return byKey; } };
} };
