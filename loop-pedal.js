// loop-pedal: record what you play, then add to it. Shapes and strings share it. The markup is in _pieces/<id>.html (.pedals), the layout in loop-pedal.css.
//
//   const pedal = LoopPedal.mount({ play, blocked, fromFirst })
//     play(what, wait)   the loop plays this again, `wait` seconds from now
//     blocked()          true while a press on the button should do nothing (the scales are open)
//     fromFirst          the loop starts at the first note, not at the press, for when the hand that presses is the hand that plays
//   pedal.record(what)   a hand played this. Kept only while recording
//   pedal.draw()         once a frame, last: plays what is due, and draws the loop beside the button
//   pedal.on             there is a loop, or one is being recorded
//   pedal.recording      what you play now is kept. pedal.byKey: enter began it, not the button
//
// Press once to record, again to close the loop, then on and off to add to it. The page's own Enter does the same, and backspace clears it.
const LoopPedal = { mount({ play, blocked = () => false, fromFirst = false }) {
  const AHEAD = 0.05, SHORTEST = 0.4, WIDE = 144;   // AHEAD: notes are sent this early with their exact time, so they do not wait for a frame
  const el = document.getElementById("loop"), wipe = document.getElementById("unloop"), touch = matchMedia("(pointer: coarse)");
  const seconds = () => performance.now() / 1000;
  let state, start, len, events, sent, byKey = false;   // state: off | rec | play | dub
  function clear() { state = "off"; start = null; len = 0; events = []; sent = 0; }
  clear();
  function press(key) {
    const t = seconds();
    if (state === "off") { state = "rec"; start = fromFirst ? null : t; }
    else if (state === "rec") { if (start === null) return clear(); len = Math.max(SHORTEST, t - start); sent = start + len - 0.001; state = "play"; }
    else state = state === "play" ? "dub" : "play";
    if (state === "rec" || state === "dub") byKey = key;
  }
  function record(what) {
    const t = seconds();
    if (state === "rec") { start ??= t; events.push({ what, at: t - start, from: 0 }); }
    else if (state === "dub") events.push({ what, at: (t - start) % len, from: t + len / 2 });   // from: it has just been heard, so not again until next time round
  }
  function run() {
    if (!len) return;
    const t = seconds(), to = t + AHEAD, since = Math.max(sent, t - AHEAD);
    if (to <= since) return;
    for (const e of events) {
      const due = start + e.at + Math.ceil((since - start - e.at) / len) * len;
      if (due < to && due >= e.from) play(e.what, Math.max(0, due - t));
    }
    sent = to;
  }
  function draw() {
    run();
    const t = touch.matches, label = { off: t ? "loop" : "loop: enter", rec: t ? "● tap to close" : "● enter to close", play: t ? "tap to add" : "enter to add", dub: "● adding" }[state];
    if (el.textContent !== label) { el.textContent = label; el.toggleAttribute("data-on", state !== "off"); wipe.hidden = !len; }
    if (!len) return;
    const b = el.getBoundingClientRect(), x = b.right - WIDE, y = b.bottom - 6;
    stroke(theme().fg); strokeWeight(2); line(x, y, x + WIDE * (((seconds() - start) % len) / len), y);
    noStroke(); fill(theme().fg); for (const e of events) circle(x + WIDE * (e.at / len), y - 5, 3);
  }
  // The pedal goes down with the finger, not when it lifts, so the loop closes on the beat. A click with no finger is a keyboard or a screen reader.
  el.addEventListener("pointerdown", () => { if (!blocked()) press(false); });
  el.addEventListener("click", (e) => { if (!e.detail) press(true); });
  for (const type of ["pointerdown", "click"]) wipe.addEventListener(type, clear);   // on the way down, as a tap soon after the last one gives no click
  for (const b of [el, wipe]) b.addEventListener("mousedown", (e) => e.preventDefault());   // a click leaves the keyboard with the page
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.key !== "Enter" && e.key !== "Backspace") || e.target.matches?.("input")) return;
    if (e.key === "Enter" && e.target.matches?.("button:focus-visible, a:focus-visible")) return;   // it presses what the keyboard is on
    e.preventDefault(); if (e.repeat) return;
    if (e.key === "Enter") press(true); else clear();
  });
  return { record, draw, get on() { return state !== "off"; }, get recording() { return state === "rec" || state === "dub"; }, get byKey() { return byKey; } };
} };
