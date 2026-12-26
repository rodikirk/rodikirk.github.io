// The day's puzzle, the scores kept on this device, and how a score reads. Shared by the games and the index.
import { GAMES } from "./games.js";
// Days are counted in UTC so that everyone has the same puzzle at the same moment.
const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
export const today = () => dayKey();
export function seeded(text) {
  let a = 2166136261; for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619); a >>>= 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const scores = {
  load(id) { try { return JSON.parse(localStorage.getItem("smm:" + id)) || {}; } catch (e) { return {}; } },
  today(id) { const s = this.load(id); return s.day === today() ? s.value : null; },
  save(id, value, daily) {
    const s = this.load(id), up = GAMES[id].more === "up";
    if (s.best == null || (up ? value > s.best : value < s.best)) s.best = value;
    if (daily && s.day !== today()) { s.day = today(); s.value = value; }
    try { localStorage.setItem("smm:" + id, JSON.stringify(s)); } catch (e) {}
    return s;
  },
};
// "1 loop", "2 loops": units are written as plurals.
export const units = (v, unit) => (fmt(v) === "1" ? unit.replace(/^(bar|cent|leap|loop|null|roll|semitone)s\b/, "$1") : unit);
// A score as words: "12 ms off", "0.4% off". null counts its nulls first and then the hits that never cancelled.
export function scoreText(id, v) {
  if (id === "null") return v <= 3 ? v + (v === 1 ? " null" : " nulls") : v - 3 + (v === 4 ? " hit left over" : " hits left over");
  if (id === "motif") return v <= 6 ? v + (v === 1 ? " try" : " tries") : v - 6 + (v === 7 ? " note missed" : " notes missed");
  const u = units(v, GAMES[id].unit); return fmt(v) + (u[0] === "%" ? "" : " ") + u;
}
export const fmt = (v) => (Math.abs(v) >= 10 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1)).replace("-", "−");
