// The controls for choosing versions, on the record itself. They only appear where the page can reach home (the Mac that makes the versions, on Rodi's
// private network): when the page is served from there, or once it has been opened with #admin=<its address>, which this device then remembers. #admin=off forgets it.
// Each part's row becomes: back, the version you are hearing, on. What a part is left on is the choice. The website changes when you press publish.
const Admin = (() => {
  const KEY = "mbalax-home", FIRST = "first", here = location.port === "8813" || /\.ts\.net$/.test(location.hostname), asked = /^#admin=([a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net(?::\d+)?|off)$/.exec(location.hash);
  let at = null, data = null, on = false, part = -1, rows = [], reach = true, waiting = new Map(), told = "", busy = all0(), listing = false, shown = [];
  function all0() { return [0, 0, 0]; }
  try { if (asked) { asked[1] === "off" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, asked[1]); history.replaceState(null, "", location.pathname + location.search); } const saved = localStorage.getItem(KEY); at = here ? "" : saved ? `https://${saved}/` : null; } catch (e) { at = here ? "" : null; }
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), styleOf = (i) => clamp(Math.round(goal[i]) + 2, 0, 4), slotOf = (i) => `${song + 1}/${PARTS[i].name}/${STYLES[styleOf(i)].name}`;
  // ---------- talking to home ----------
  async function ask(body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
    try { const r = await fetch(at + (body ? "api/do" : "api/state"), body ? { method: "POST", headers: { "Content-Type": "application/json", "X-Takes": "1" }, body: JSON.stringify(body), signal: stop.signal } : { cache: "no-store", signal: stop.signal }), v = await r.json(); reach = true; if (!r.ok) throw new Error(v.error || "home said no"); data = v; for (const id of [...waiting.keys()]) { const t = data.takes.find((q) => q.id === id); if (t && (t.ready || t.failed)) { told = t.ready ? `Ready: ${t.label}, ${t.part}, ${t.style}.` : `Failed: ${t.label}.`; waiting.delete(id); } } return v; }
    catch (e) { if (e.name === "AbortError" || e instanceof TypeError) reach = false; else told = "That did not work: " + e.message; return null; } finally { clearTimeout(t); }
  }
  // ---------- versions ----------
  function versions(slot) {
    const [n, p, style] = slot.split("/"); if (!data || style === "original") return [];
    return [{ id: FIRST, label: "first version", ready: true, text: (data.first[slot] || {}).text }, ...data.takes.filter((t) => t.song === +n && t.part === p && t.style === style && t.ready && t.mark !== "no")];
  }
  const chosenIn = (slot) => data.chosen[slot] || FIRST;
  const cells = new Map(); async function bring(slot, id) {
    const [n, p, style] = slot.split("/"); if (id === FIRST) return put(slot, { url: `${at}stems/${n}/${p}_${style}.flac` });
    if (!cells.has(id)) { const r = await fetch(`${at}take/${id}.json`); if (!r.ok) throw new Error(id); cells.set(id, await r.json()); }
    put(slot, { url: `${at}take/${id}.flac?mix=1`, cells: cells.get(id).cells, word: cells.get(id).word });
  }
  async function step(i, by) {
    const slot = slotOf(i), V = versions(slot); if (loading || V.length < 2) return; const k = Math.max(0, V.findIndex((t) => t.id === chosenIn(slot))), to = V[mod(k + by, V.length)]; await use(i, slot, to.id);
    const then = V[mod(k + by * 2, V.length)]; if (then.id !== FIRST && S.live) fetch(`${at}take/${then.id}.flac?mix=1`).catch(() => {});       // the one after, so the next tap is quick
  }
  async function use(i, slot, id) {
    if (id === FIRST) delete data.chosen[slot]; else data.chosen[slot] = id; told = ""; busy[i]++; draw(); const saved = ask({ what: "use", slot, id: id === FIRST ? null : id });
    try { await bring(slot, id); if (slot.startsWith(song + 1 + "/")) await swap(i, STYLES.findIndex((s) => slot.endsWith("/" + s.name))); } catch (e) { told = "That version did not load."; console.error(e); }
    busy[i]--; await saved; draw(); dress();
  }
  // ---------- what has come in ----------
  // The versions Rodi asked for and has not heard yet. A tap puts one on the record, in its own song and style, and plays it.
  const fresh = () => data.takes.filter((t) => t.asked && t.mark !== "no" && (!t.ready || !t.heard));
  async function go(t) {
    if (loading || next) { told = "Still loading a song."; return draw(); } wake(); const i = PARTS.findIndex((p) => p.name === t.part), st = STYLES.findIndex((s) => s.name === t.style), slot = `${t.song}/${t.part}/${t.style}`;
    home = st; goal.fill(st - 2); t.heard = true; if (t.song - 1 === song) { await use(i, slot, t.id); if (!going && !loading) start(); return; }
    data.chosen[slot] = t.id; told = ""; draw(); const saved = ask({ what: "use", slot, id: t.id });
    try { await bring(slot, t.id); if (!next && !loading) { const was = going; pick(t.song - 1); if (!was) start(); } } catch (e) { told = "That version did not load."; console.error(e); } await saved; draw();
  }
  function list() {
    const ids = new Set(shown), T = data.takes.filter((t) => ids.has(t.id) || fresh().includes(t)); shown = T.map((t) => t.id); const box = arrivals.querySelector("ol"), key = JSON.stringify(T.map((t) => [t.id, t.ready, t.heard, t.failed, data.chosen[`${t.song}/${t.part}/${t.style}`] === t.id, data.status.doing === t.id])); arrivals.style.cssText = panel.style.cssText || ""; const s = STYLES[home]; arrivals.style.cssText = `--g:${s.g};--t:${s.t};--s:${s.s}`;
    if (box.dataset.key === key) return; box.dataset.key = key; const rank = (t) => (t.ready ? 0 : 1);
    box.replaceChildren(...[...T].sort((a, b) => rank(a) - rank(b) || a.song - b.song).map((t) => {
      const li = make("li"), b = make("button"), on = data.chosen[`${t.song}/${t.part}/${t.style}`] === t.id; b.disabled = !t.ready; b.append(make("b", "", t.label), make("span", "", `mbalax 0${t.song}, ${t.style}, ${t.part}` + (t.ready ? `\n${facts(t)}` : ""))); b.append(make("em", "", t.ready ? (on ? "on the record" : t.heard ? "heard" : "new") : t.failed ? "failed" : data.status.doing === t.id ? "being made" : "waiting")); b.onclick = () => go(t); li.append(b); return li;
    })); if (!T.length) box.append(make("li", "", "Nothing new. Ask for more under words."));
  }
  const facts = (t, slot) => [t.strength ? `strength ${Math.round(t.strength * 100)}` : "", t.groove != null ? `groove ${Math.round(t.groove * 100)}%` : "", t.notes != null ? `notes ${Math.round(t.notes * 100)}%` : ""].filter(Boolean).join(", ");
  // ---------- the page ----------
  let desk, panel, bits, arrivals, bell;
  function build() {
    strips.forEach((q, i) => {
      const back = make("button", "step"), label = make("p", "which"), name = make("b"), sub = make("span"), next = make("button", "step"), more = make("button", "more", "words"), row = make("div", "keys"); label.append(name, sub);
      for (const [b, icon, text, by] of [[back, "‹", "version before, ", -1], [next, "›", "next version, ", 1]]) { b.textContent = icon; b.setAttribute("aria-label", text + PARTS[i].name); b.onclick = () => step(i, by); }
      more.onclick = () => { listing = false; part = part === i ? -1 : i; draw(); panel.scrollTop = 0; }; more.setAttribute("aria-label", "words for " + PARTS[i].name); row.append(make("em", "", PARTS[i].name), q.s, q.m, more); q.d.append(back, label, next, row); rows.push({ back, name, sub, next, more, d: q.d, was: "" });
    });
    desk = make("div"); desk.id = "desk"; const edit = make("label"), sw = make("input", "rk-switch"), go = make("button", "rk-go"), news = make("p"); sw.type = "checkbox"; sw.setAttribute("role", "switch"); edit.append(sw, make("span", "", "versions")); news.setAttribute("role", "status"); sw.onchange = () => { on = sw.checked; if (on && goal.every((v) => !v)) $("styles").children[0].click(); if (!on) { part = -1; listing = false; } looping(on); draw(); }; go.onclick = async () => { go.disabled = true; await ask({ what: "publish" }); draw(); }; bell = make("button"); bell.id = "bell"; bell.onclick = () => { listing = !listing; part = -1; shown = []; draw(); }; desk.append(edit, go, news); $("spring").after(bell); $("hands").append(desk);
    panel = make("section"); panel.id = "words"; panel.hidden = true;
    panel.innerHTML = `<header><h2></h2><button type="button" id="shut">close</button></header><p id="facts"></p><p id="text"></p><div class="keys"><button type="button" class="rk-go" id="perm">two permutations</button><button type="button" class="rk-go rk-go--line" id="bin">throw away</button></div>
      <form><h3>Write a new one</h3><label>What should it sound like?<textarea name="text" rows="4" maxlength="900"></textarea></label><button type="button" id="copy">start from the words above</button>
      <label><span>Strength <output>70</output></span><input class="rk-slide" type="range" name="strength" min="45" max="92" value="70"><small><i>closer to yours</i><i>further away</i></small></label>
      <label class="tick"><input type="checkbox" name="all"> all three songs</label><button class="rk-go" type="submit">make it</button></form>`;
    arrivals = make("section"); arrivals.id = "arrivals"; arrivals.hidden = true; const head = make("header"), shut = make("button", "", "close"); shut.onclick = () => { listing = false; draw(); }; head.append(make("h2", "", "New versions"), shut); arrivals.append(head, make("ol")); $("foot").before(arrivals);
    $("foot").before(panel); const q = (s) => panel.querySelector(s), f = q("form"); bits = { h: q("h2"), facts: q("#facts"), text: q("#text"), perm: q("#perm"), bin: q("#bin"), copy: q("#copy"), f };
    const now = () => { const slot = slotOf(part), V = versions(slot); return [slot, V.find((t) => t.id === chosenIn(slot)) || V[0]]; }, level = (v) => { f.strength.value = v; f.querySelector("output").textContent = v; };
    f.strength.oninput = () => level(f.strength.value); q("#shut").onclick = () => { part = -1; draw(); }; bits.copy.onclick = () => { const t = now()[1]; f.text.value = plain(t.text); if (t.strength) level(Math.round(t.strength * 100)); f.text.focus(); };
    const order = async (body, say) => { const had = new Set(data.takes.map((t) => t.id)); if (!(await ask(body))) return draw(); for (const t of data.takes) if (!had.has(t.id)) waiting.set(t.id, 1); told = say; draw(); };
    bits.perm.onclick = () => order({ what: "more", id: now()[1].id }, "Making two permutations.");
    bits.bin.onclick = async () => { const [slot, t] = now(), i = part, V = versions(slot), k = V.findIndex((v) => v.id === t.id); if (t.id === FIRST) return; await use(i, slot, V[k - 1].id); await ask({ what: "mark", id: t.id, mark: "no" }); draw(); };
    f.onsubmit = async (e) => { e.preventDefault(); if (!f.text.value.trim()) return f.text.focus(); const [, p, style] = slotOf(part).split("/"); await order({ what: "new", part: p, style, songs: f.all.checked ? [1, 2, 3] : [song + 1], text: f.text.value, strength: f.strength.value / 100 }, "Making it."); if (reach) f.text.value = ""; };
  }
  const plain = (s) => (s || "").replace(/^TrackType: Instrument, (Format: Duo, )?/, "");
  function draw() {
    if (!desk) return; document.body.classList.toggle("choosing", on); document.body.classList.toggle("reading", on && (part >= 0 || listing)); const [go, news] = [desk.children[1], desk.children[2]]; panel.hidden = !on || part < 0; arrivals.hidden = !on || !listing; bell.hidden = !on || !data; if (data) { const F = fresh(), k = F.filter((t) => t.ready).length, w = F.filter((t) => !t.ready && !t.failed).length; bell.textContent = k ? `${k} new` : w ? `${w} being made` : "new"; bell.setAttribute("aria-expanded", listing); if (listing) list(); }
    if (data) rows.forEach((r, i) => {
      const slot = slotOf(i), V = versions(slot), k = Math.max(0, V.findIndex((t) => t.id === chosenIn(slot))), t = V[k]; r.back.disabled = r.next.disabled = V.length < 2; r.more.disabled = !t; r.more.setAttribute("aria-pressed", part === i);
      r.name.textContent = t ? t.label : "your original"; r.sub.textContent = !t ? "pick a style to choose versions" : busy[i] ? "loading" : [`${k + 1} of ${V.length}`, facts(t, slot)].filter(Boolean).join(", ");
      if (part === i && !t) part = -1;
      if (part === i) { const s = STYLES[styleOf(i)]; panel.style.cssText = `--g:${s.g};--t:${s.t};--s:${s.s}`; bits.h.textContent = t.label; bits.facts.textContent = [`${k + 1} of ${V.length}`, facts(t, slot)].filter(Boolean).join(", "); bits.text.textContent = plain(t.text) || "No words kept for this one."; bits.perm.disabled = bits.bin.disabled = t.id === FIRST; bits.copy.disabled = !t.text; }
    });
    const W = data && data.site, n = W ? W.waiting.length : 0, working = W && W.state === "working"; go.hidden = !on; go.disabled = !reach || working || !n; go.textContent = working ? (W.making ? "making whole songs" : "publishing") : n ? `publish ${n} ${n === 1 ? "change" : "changes"}` : "published";
    const Q = data && data.status, stale = Q && data.now - Q.at > 400; news.hidden = !on; news.textContent = !reach ? "Home is not answering. Check that Tailscale is on and iCloud Private Relay is off." : !data ? "" : [told, W.state.startsWith("failed") ? "Publishing failed: " + W.state.slice(8) : W.state === "done" && data.now - W.at < 120 ? "On the site in about a minute." : "", stale ? "Home has stopped making versions." : waiting.size ? `${waiting.size} on the way.` : Q.what === "passage" ? `Home is making ${Q.left} more versions.` : Q.what === "whole song" ? `Home is making ${Q.left} of your picks into whole songs.` : ""].filter(Boolean).join(" ");
  }
  // Called once by the record, after it has read what is on the site and before it loads any sound.
  async function begin() {
    if (at === null) return; build(); draw(); const first = ask(); await Promise.race([first, wait(5000)]); const catchUp = async () => { if (!data) return; const want = new Set([...Object.keys(data.chosen), ...Object.keys(takes.slots)]); await Promise.all([...want].map(async (slot) => { try { const v = takes.slots[slot], id = chosenIn(slot), has = v ? v.id || FIRST : FIRST; if (id !== has) { await bring(slot, id); if (bufs && slot.startsWith(song + 1 + "/")) { const [, p, s] = slot.split("/"); await swap(PARTS.findIndex((q) => q.name === p), STYLES.findIndex((q) => q.name === s)); } } } catch (e) { console.error(e); } })); };
    if (data) await Promise.race([catchUp(), wait(6000)]); else first.then(async () => { await catchUp(); dress(); draw(); });
    if (here) { desk.querySelector("input").click(); } draw();
    setInterval(async () => { if (on && document.visibilityState === "visible" && !busy.some(Boolean)) { const had = !!data; await ask(); if (!had && data) { await catchUp(); dress(); } draw(); } }, 12000);
  }
  let seen = ""; const watch = () => { if (!on) return; const k = song + goal.map((v) => Math.round(v)).join(); if (k !== seen) { seen = k; draw(); } };   // the rows follow the song and the styles
  return { start: begin, watch };
})();
