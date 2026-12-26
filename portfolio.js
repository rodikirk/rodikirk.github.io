// The doors at the top of the portfolio stay in view and stand on the section being read, and the page takes the colour of the screen being read.
(() => {
  const doors = [...document.querySelectorAll(".jump a")], parts = doors.map((d) => document.querySelector(d.hash)), screens = [...document.querySelectorAll(".one")];
  let shown;
  const mark = () => {
    const line = innerHeight * 0.45, last = (list) => Math.max(0, list.findLastIndex((p) => p.getBoundingClientRect().top <= line));
    const at = last(parts), now = screens[last(screens)];
    doors.forEach((d, i) => (i === at ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current")));
    // Not remembered: the colour a visitor chose elsewhere is still theirs when they leave.
    if (now !== shown && window.RKField) { shown = now; window.RKField.set(now.dataset.field, false); }
  };
  addEventListener("scroll", mark, { passive: true }); addEventListener("resize", mark);
  document.addEventListener("rk-field", () => setTimeout(() => { shown = null; mark(); }), { once: true });   // once rk-design is up
  addEventListener("load", mark); mark();
})();
