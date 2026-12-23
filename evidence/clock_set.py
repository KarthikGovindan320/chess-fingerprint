"""Build a fixed-time-control benchmark with disjoint games across all accounts."""

import json, re
from pathlib import Path

players = (
    "hikaru danielnaroditsky nihalsarin gmjoey1 jospem blitzstream hansontwitch".split()
)
out = []
answers = []
seen = set()
for month, limit in [("01", 100), ("02", 50)]:
    for name in players:
        games = []
        for g in (
            Path(f"data/clock/{name}-{month}.pgn").read_text().split("[Event ")[1:]
        ):
            h = dict(re.findall(r'\[(\w+) "(.*?)"\]', g))
            if (
                h.get("TimeControl") != "180"
                or h.get("FEN")
                or h.get("Variant", "Standard") != "Standard"
            ):
                continue
            names = [h["White"].lower(), h["Black"].lower()]
            if name not in names:
                continue
            side = names.index(name)
            if names[1 - side] in players:
                continue
            line = g[g.index("\n\n") :].strip()
            if line.count("[%clk") < 32:
                continue
            tokens = re.sub(r"\{[^}]+\}|\d+\.+", "", line).split()[:-1]
            prefix = " ".join(tokens[:32])
            if len(tokens) < 32 or prefix in seen:
                continue
            seen.add(prefix)
            games.append((h["UTCDate"], h["UTCTime"], side, line))
        print(name, month, len(games))
        games.sort()
        assert len(games) >= limit
        for i in range(limit):
            date, time, s, line = games[(2 * i + 1) * len(games) // (2 * limit)]
            label = name if month == "01" else "?"
            out.append(
                f'[Event "Blitz"]\n[White "{label if not s else "?"}"]\n[Black "{label if s else "?"}"]\n[TimeControl "180"]\n[Result "*"]\n\n'
                + re.sub(r"(1-0|0-1|1/2-1/2)$", "*", line)
            )
            if month == "02":
                answers.append([name, s])
Path("data/timed-input.pgn").write_text("\n\n".join(out) + "\n\n")
Path("data/timed-key.json").write_text(json.dumps(answers))
