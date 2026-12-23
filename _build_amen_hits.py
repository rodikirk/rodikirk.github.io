#!/usr/bin/env python3
"""Find where each of the 32 eighth notes in amen-break.wav really starts, how loud it was played and how it dies away, and write amen-hits.js.

    uv run --with numpy --no-project python _build_amen_hits.py

The break is four bars and was played by a person, so the hits are not on an even grid. Each cut goes just before its hit.
To use another recording: same four bars, mono, 16 bit, 44.1 kHz, trimmed to loop. Then run this again.
"""
import json, os, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
w = wave.open(os.path.join(HERE, "amen-break.wav")); sr = w.getframerate(); n = w.getnframes()
assert w.getnchannels() == 1 and w.getsampwidth() == 2, "mono, 16 bit"
x = np.frombuffer(w.readframes(n), "<i2").astype(float) / 32768
HOP = sr // 1000                                               # about a millisecond
f = np.append(0, x[1:] - 0.95 * x[:-1])                        # lean towards the attack
e = np.array([np.sqrt(np.mean(f[max(0, i - HOP):i + HOP] ** 2)) for i in range(0, n, HOP)]) + 1e-4
db = 20 * np.log10(e)
starts = []
for k in range(32):
    mid = k * n / 32
    if k == 0: starts.append(0); continue
    a, b = int((mid - 0.035 * sr) / HOP), int((mid + 0.055 * sr) / HOP)
    rise = [db[i:i + 4].max() - db[i - 5:i].mean() for i in range(a, b)]
    p = a + int(np.argmax(rise))                               # the steepest place
    while p > a and db[p - 1] < db[p] - 0.5: p -= 1            # back to where it began to rise
    starts.append(max(0, p * HOP - int(0.002 * sr)))
late = [(s - k * n / 32) / sr * 1000 for k, s in enumerate(starts)]
print("ms after an even grid:", " ".join(f"{v:.0f}" for v in late))
assert all(0.7 * n / 32 < b - a < 1.3 * n / 32 for a, b in zip(starts, starts[1:] + [n])), "a cut is out of place"
# How loud each half of each eighth note was played: 1 is the loudest on the record.
half = [np.sqrt(np.mean(p ** 2)) for a, b in zip(starts, starts[1:] + [n]) for p in (x[a:(a + b) // 2], x[(a + b) // 2:b])]
loud = [[round(float(v / max(half)), 2) for v in half[i:i + 2]] for i in range(0, 64, 2)]
# How each hit dies away and how high it is pitched, for its first half, its second half and the whole of it.
# ring: where the middle of its sound falls, so a small number is a short hit. fine: from 0 to 1, the brightest.
def ring(p):
    v = np.array([np.sqrt(np.mean(q ** 2)) for q in np.array_split(p, 24)]); return round(float((v * (np.arange(24) + 0.5)).sum() / v.sum() / 24), 3)
def pitch(p):
    F = np.abs(np.fft.rfft(p)) ** 2; hz = np.fft.rfftfreq(len(p), 1 / sr); keep = hz > 200; return float(np.log2((F * hz)[keep].sum() / F[keep].sum()))
parts = [(x[a:(a + b) // 2], x[(a + b) // 2:b], x[a:b]) for a, b in zip(starts, starts[1:] + [n])]
rings = [[ring(p) for p in three] for three in parts]
fine = [[pitch(p) for p in three] for three in parts]; lo, hi = min(map(min, fine)), max(map(max, fine))
fine = [[round((v - lo) / (hi - lo), 2) for v in three] for three in fine]
row = lambda v: json.dumps(v, separators=(",", ":"))
open(os.path.join(HERE, "amen-hits.js"), "w").write(f"""// Made by _build_amen_hits.py from amen-break.wav. Where each of its 32 eighth notes starts, in samples,
// how loud its two halves were played, how long each rings and how bright it is (first half, second half, all of it).
const AMEN = {{ rate: {sr}, length: {n}, starts: {json.dumps(starts)},
  loud: {json.dumps(loud)},
  ring: {row(rings)},
  fine: {row(fine)} }};
if (typeof module !== "undefined") module.exports = AMEN;
""")
