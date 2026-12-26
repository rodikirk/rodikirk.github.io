// The bar along the top of every page, and the menu that drops from it. The menu is a native popover, so it opens,
// closes on Escape or a tap outside, and gives focus back without this file. This adds the playing:
// each row is a string, and moving down the menu strums it.
(() => {
  const bar = document.querySelector(".bar"), menu = document.getElementById("set"), pick = bar.querySelector(".bar-pick"), icon = pick.querySelector("rk-symbol");
  const rows = [...menu.querySelectorAll("li")], links = rows.map((r) => r.querySelector("a")), line = bar.querySelector("rk-string");
  const stops = [...links, ...menu.querySelectorAll(".menu-door")];   // everywhere the arrow keys go: the widgets, then the games and the portfolio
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

  // The i beside the name says what this is. While it is open nothing behind it plays: no press, move or key gets past it.
  const info = document.getElementById("info"), about = document.getElementById("about");
  if (info) {
    let byKey = false;
    info.addEventListener("click", (e) => { byKey = e.detail === 0; if (menu.matches(":popover-open")) menu.hidePopover(); about.showModal(); });
    document.getElementById("aboutshut").addEventListener("click", () => about.close());
    about.addEventListener("click", (e) => { const r = about.getBoundingClientRect(); if (e.target === about && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) about.close(); });
    about.addEventListener("close", () => { if (byKey) info.focus({ preventScroll: true }); });   // Safari does not give focus back by itself. After a tap it would only leave a box round the button
    for (const type of ["pointerdown", "pointermove", "mousedown", "touchstart", "keydown"]) about.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }

  // A widget's catalogue number is its key: 7 opens rks 007. Not on shapes, where every key plays.
  addEventListener("keydown", (e) => {
    if (links.find((a) => a.hasAttribute("aria-current") && a.getAttribute("href").endsWith("shapes.html"))) return;
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest("input, textarea, dialog"))) return;
    const to = links.find((a) => a.dataset.key === e.key); if (to && window.Place) Place.go(to.href); else if (to) location.href = to.href;
  });

  // Touch: a sheet or the strip of scales follows the finger down, and goes if you pull it far enough or flick it. A sheet is
  // pulled by its head, so what is in it can still scroll.
  let pull = null;
  const small = matchMedia("(max-width: 720px), (max-height: 480px)");
  addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !small.matches || !e.target.closest) return;
    const sheet = e.target.closest(".sheethead") ? e.target.closest("dialog") : e.target.closest(".picker");
    pull = sheet && { sheet, id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, by: 0, on: false };
  }, true);
  addEventListener("pointermove", (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const dy = e.clientY - pull.y;
    if (!pull.on && dy > 8 && dy > Math.abs(e.clientX - pull.x)) pull.on = true;
    if (pull.on) { pull.by = Math.max(0, dy); pull.sheet.style.transform = `translateY(${pull.by}px)`; }
  }, true);
  const letGo = (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const { sheet, on, by, t } = pull; pull = null; sheet.style.transform = ""; if (!on) return;
    const eat = (c) => { c.stopPropagation(); c.preventDefault(); };   // the click that ends a pull chooses nothing
    addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => removeEventListener("click", eat, true), 60);
    if (e.type === "pointerup" && (by > 80 || (by > 24 && by / (e.timeStamp - t) > 0.5))) { if (sheet.close) sheet.close(); else sheet.hidePopover(); }
  };
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, letGo, true);
  // Older iPhones do not close a pop-up when you tap beside it.
  addEventListener("pointerdown", (e) => { if (menu.matches(":popover-open") && e.target.closest && !e.target.closest(".bar, .menu")) setTimeout(() => menu.matches(":popover-open") && menu.hidePopover()); }, true);
})();
