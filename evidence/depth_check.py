"""Audit search depth on fixed positions, then compare paired game predictions."""

from pathlib import Path
import csv, json, re, sys, statistics
from collections import Counter


def sample():
    import chess.pgn
    import analyze
    import shutil

    analyze.init(shutil.which("stockfish") or "/usr/games/stockfish", 1400)
    targets = json.loads(Path("data/timed-key.json").read_text())
    depths = {1400: [], 42000: []}
    with open("data/timed-input.pgn") as src:
        for i in range(1050):
            g = chess.pgn.read_game(src)
            if i < 700 or (i - 700) % 5:
                continue
            b = g.board()
            for j, m in enumerate(g.mainline_moves()):
                if j == 24 + targets[i - 700][1]:
                    break
                b.push(m)
            for budget, records in depths.items():
                analyze.send("ucinewgame")
                analyze.send("position fen " + b.fen())
                analyze.send(f"go nodes {budget}")
                depth = 0
                for line in analyze.sf.stdout:
                    if line.startswith("bestmove"):
                        break
                    if " multipv 2 " in line and " pv " in line:
                        depth = int(line.split(" depth ")[1].split()[0])
                if depth:
                    records.append(depth)
    print(
        {k: (len(v), statistics.median(v), min(v), max(v)) for k, v in depths.items()}
    )
    Path("evidence/depth-sample.json").write_text(json.dumps(depths))


def compare():
    def rows(name):
        with open("evidence/" + name + ".csv") as f:
            return list(csv.DictReader(f))

    shallow = rows("timed")
    deep = rows("timed-42000")
    assert len(deep) == len(shallow) == 350
    for a, b in zip(shallow, deep):
        assert all(
            a[k] == b[k]
            for k in [
                "file",
                "side",
                "actual",
                "moves",
                "movesRank",
                "timing",
                "timingRank",
                "timedMoves",
            ]
        )
    for k in ["engine", "both"]:
        pairs = Counter(
            (a[k + "Rank"] == "1", b[k + "Rank"] == "1") for a, b in zip(shallow, deep)
        )
        print(
            k,
            "gained",
            pairs[False, True],
            "lost",
            pairs[True, False],
            "changed",
            sum(a[k] != b[k] for a, b in zip(shallow, deep)),
        )

    def pgn(run):
        return Path(f"data/{run}-engine.pgn").read_text().strip().split("\n\n[Event ")

    tags = re.compile(r"\[%choice (\d),\d+,-?\d+\]")
    clocks = re.compile(r"\{([^}]+)\}")
    target = json.loads(Path("data/timed-key.json").read_text())
    rank_changes = Counter()
    for i, (a, b) in enumerate(zip(pgn("timed"), pgn("timed-42000"), strict=True)):
        assert " ".join(tags.sub("", a).split()) == " ".join(tags.sub("", b).split())
        if i < 700:
            continue
        side = target[i - 700][1]
        for old, new in zip(
            clocks.findall(a)[side::2], clocks.findall(b)[side::2], strict=True
        ):
            if tags.search(old) and tags.search(new):
                rank_changes[tags.search(old)[1], tags.search(new)[1]] += 1
    print(
        "decisions",
        sum(rank_changes.values()),
        "changed",
        sum(v for (a, b), v in rank_changes.items() if a != b),
    )


if __name__ == "__main__":
    if "--sample" in sys.argv:
        sample()
    else:
        compare()
