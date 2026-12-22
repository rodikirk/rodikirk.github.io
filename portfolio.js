// The doors at the top of the portfolio stay in view and stand on the section being read.
(() => {
  const doors = [...document.querySelectorAll(".jump a")], parts = doors.map((d) => document.querySelector(d.hash));
  const mark = () => {
    const line = innerHeight * 0.35, end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    let at = parts.findLastIndex((p) => p.getBoundingClientRect().top <= line); if (end) at = parts.length - 1;
    doors.forEach((d, i) => (i === at ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current")));
  };
  addEventListener("scroll", mark, { passive: true }); addEventListener("resize", mark); mark();
})();
