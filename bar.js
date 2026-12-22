// The bar along the top of every page, and the menu that drops from it. The menu is a native popover, so it opens,
// closes on Escape or a tap outside, and gives focus back without this file. This adds the playing:
// each row is a string, and moving down the menu strums it.
(() => {
  const bar = document.querySelector(".bar"), menu = document.getElementById("set"), pick = bar.querySelector(".bar-pick"), icon = pick.querySelector("rk-symbol");
  const rows = [...menu.querySelectorAll("li")], links = rows.map((r) => r.querySelector("a")), line = bar.querySelector("rk-string");
  const stops = [...links, menu.querySelector(".menu-door")];   // everywhere the arrow keys go: the widgets, then the portfolio
  const ring = (s, at, how) => s.pluck && s.pluck(at, how);
  const NOTES = [74, 72, 69, 67, 65, 62, 60, 57, 55, 53, 50];   // D minor pentatonic, top string highest
  function sing(i, vel) { const A = window.siteAudio; if (A && A.on) A.pluck(440 * Math.pow(2, (NOTES[i % NOTES.length] - 69) / 12), vel, 0.35, 0.2, undefined, 0.45 - (0.9 * i) / Math.max(1, rows.length - 1)); }   // low to the left
  function strum(i, at) { ring(rows[i].querySelector("rk-string"), at, 0.6); sing(i, 0.01); }
  rows.forEach((row, i) => {
    row.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { const b = row.getBoundingClientRect(); strum(i, Math.min(0.95, Math.max(0.05, (e.clientX - b.left) / b.width))); } });
    links[i].addEventListener("focus", () => { if (links[i].matches(":focus-visible")) strum(i, 0.3); });
  });
  menu.addEventListener("toggle", (e) => {
    const open = e.newState === "open"; icon.setAttribute("name", open ? "close" : "menu");
    if (open) ring(line, 0.15, 0.8);
  });
  menu.addEventListener("keydown", (e) => {
    const at = stops.indexOf(document.activeElement), to = { ArrowDown: at + 1, ArrowUp: at < 0 ? stops.length - 1 : at - 1, Home: 0, End: stops.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); stops[(to + stops.length) % stops.length].focus(); }
  });
  // Down from the button steps into the menu.
  pick.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); if (!menu.matches(":popover-open")) menu.showPopover(); (stops.find((a) => a.hasAttribute("aria-current")) || stops[0]).focus(); } });

  // The widgets listen to the whole window. A press that starts on the bar or the menu is not for them.
  // (Lifts are let through, so nothing is left held down.)
  for (const type of ["pointerdown", "mousedown", "touchstart"]) for (const el of [bar, menu]) el.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  menu.addEventListener("keydown", (e) => { if (e.key !== "Escape") e.stopPropagation(); });
  bar.addEventListener("keydown", (e) => { if (e.key !== "Escape" && (menu.matches(":popover-open") || ["Enter", " ", "ArrowDown"].includes(e.key))) e.stopPropagation(); });

  // A widget's catalogue number is its key: 7 opens rks 007. Not on shapes, where every key plays.
  if (!links.find((a) => a.hasAttribute("aria-current") && a.getAttribute("href").endsWith("shapes.html"))) addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest("input, textarea, dialog"))) return;
    const to = links.find((a) => a.dataset.key === e.key); if (to) location.href = to.href;
  });
})();
