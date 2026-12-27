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
  // Arriving at one screen from another page, go straight there: Safari gives up part way through the smooth scroll.
  const to = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), arrive = () => to && to.scrollIntoView({ behavior: "instant" });
  if (performance.getEntriesByType("navigation")[0]?.type === "navigate") { arrive(); addEventListener("load", () => { arrive(); requestAnimationFrame(arrive); }); }
  addEventListener("load", mark); mark();
})();
