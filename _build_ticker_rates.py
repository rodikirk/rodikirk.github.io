#!/usr/bin/env python3
"""Writes ticker-rates.js: a year of European Central Bank rates for the New Zealand dollar.
The page tops this up by itself with the days since; run this now and then so that top-up stays small."""
import datetime, json, urllib.request
start = datetime.date.today() - datetime.timedelta(days=372)
url = f"https://api.frankfurter.dev/v2/rates?base=NZD&from={start}&providers=ECB"
req = urllib.request.Request(url, headers={"User-Agent": "rates-snapshot/1.0"})
rows = json.load(urllib.request.urlopen(req, timeout=60))
by_day = {}
for r in rows:
    if r["quote"] != "NZD": by_day.setdefault(r["date"], {})[r["quote"]] = r["rate"]
days = sorted(by_day)
codes = sorted(c for c in by_day[days[-1]] if all(c in by_day[d] for d in days))
out = {"days": days, "rates": {c: [by_day[d][c] for d in days] for c in codes}}
open("ticker-rates.js", "w").write("// Made by _build_ticker_rates.py. Units of each currency that 1 New Zealand dollar buys (European Central Bank).\nvar TICKER_RATES = " + json.dumps(out, separators=(",", ":")) + ";\n")
print(len(days), "days", days[0], "to", days[-1], "·", len(codes), "currencies:", " ".join(codes))
