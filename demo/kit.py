"""Export every query from the expanded chronological benchmark without name tags."""

import json
from pathlib import Path
import zipfile

names = [
    "Viswanathan Anand",
    "Magnus Carlsen",
    "Anatoly Karpov",
    "Garry Kasparov",
    "Vladimir Kramnik",
    "Hikaru Nakamura",
    "Judit Polgár",
]


def pgn(s, m, name="?"):
    moves = " ".join(
        (str(i // 2 + 1) + ". " if i % 2 == 0 else "") + v
        for i, v in enumerate(m.split())
    )
    return f'[Event "Blind benchmark"]\n[White "{name if s == 0 else "?"}"]\n[Black "{name if s == 1 else "?"}"]\n[Result "*"]\n\n{moves} *\n\n'


dest = Path("data/kit")
dest.mkdir(exist_ok=True)
earlier = json.load(open("data/earlier.json"))
groups = json.load(open("data/chrono.json"))
refs = []
queries = []
for i, (ref, test) in enumerate(groups):
    records = earlier[i][-400:] + [[s, m] for _, s, m in ref]
    assert len(records) == 500
    refs.extend(pgn(s, m, names[i]) for s, m in records)
    for start in range(0, 20, 5):
        batch = test[start : start + 5]
        colors = "".join("WB"[s] for _, s, _ in batch)
        queries.append((colors, names[i], "".join(pgn(s, m) for _, s, m in batch)))
import random

random.Random(91).shuffle(queries)
answers = []
for j, (colors, name, text) in enumerate(queries):
    f = f"query-{j + 1:02}-{colors}.pgn"
    (dest / f).write_text(text)
    answers.append(f + "   " + name)
(dest / "answers.txt").write_text("\n".join(answers))
(dest / "reference-3500.pgn").write_text("".join(refs))
(dest / "START.txt").write_text(
    """Open index.html in Chrome, choose Identify a game, select reference-3500.pgn, and Build fingerprints. Wait until the roster shows seven players. Select one query file at a time. Select Mixed and type the five letters from its filename in order. They specify which color to score for each game. Click Identify player and check answers.txt. The files contain all 28 test batches, including mistakes. Keep Skip first 10 moves unchecked for the combined score. Use Identify another game to keep the reference library loaded. To test just one game, paste only its PGN and choose White or Black."""
)
with zipfile.ZipFile("data/Chessprint-benchmark.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write("index.html")
    for f in sorted(dest.iterdir()):
        z.write(f, f.name)
single = Path("data/singles")
single.mkdir(exist_ok=True)
individual = [
    (s, names[i], pgn(s, m)) for i, (_, test) in enumerate(groups) for _, s, m in test
]
random.Random(53).shuffle(individual)
key = []
for i, (s, name, text) in enumerate(individual, 1):
    filename = f"game-{i:03}-" + ("black" if s else "white") + ".pgn"
    (single / filename).write_text(text)
    key.append(filename + "   " + name)
(single / "answers.txt").write_text("\n".join(key))
(single / "START.txt").write_text(
    """Open index.html in Chrome. Choose Identify a game. Load reference-3500.pgn, click Build fingerprints and wait for seven players. The 3,500 labeled sides include games played between two candidates. Select any ONE file in games and choose White or Black as indicated by the filename. Click Identify player. Compare the top name with answers.txt. Use Identify another game to test the next one without rebuilding. The 140 files are shuffled and include every miss."""
)
with zipfile.ZipFile("data/Chessprint-single.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write("index.html")
    z.write(dest / "reference-3500.pgn", "reference-3500.pgn")
    for f in sorted(single.iterdir()):
        z.write(f, ("games/" if f.suffix == ".pgn" else "") + f.name)
