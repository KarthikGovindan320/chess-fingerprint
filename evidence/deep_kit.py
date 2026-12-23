"""Build a standalone, shuffled replay kit for the deeper run."""

from pathlib import Path
import csv, io, json, random, zipfile

games = Path("data/timed-42000-engine.pgn").read_text().strip().split("\n\n[Event ")
assert len(games) == 1050
answers = json.loads(Path("data/timed-key.json").read_text())
order = list(range(350))
random.Random(867).shuffle(order)
with zipfile.ZipFile("data/Chessprint-deep.zip", "w", zipfile.ZIP_DEFLATED) as out:
    out.write("index.html")
    out.writestr("reference-42000.pgn", "\n\n[Event ".join(games[:700]) + "\n\n")
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["game", "actual", "original file number"])
    for n, i in enumerate(order, 1):
        name, side = answers[i]
        filename = f"{n:03}-{'black' if side else 'white'}.pgn"
        writer.writerow([filename, name, i + 1])
        out.writestr("games/" + filename, "[Event " + games[700 + i] + "\n")
    out.writestr("answers.csv", buf.getvalue())
    for f in ["timed.csv", "timed-42000.csv", "analyze.py"]:
        out.write("evidence/" + f, f)
    out.writestr(
        "START.txt",
        """Open index.html and choose Identify a game. Load reference-42000.pgn and click Build fingerprints. Pick any one PGN in games and use the color in its filename. Click Identify player and enable Stockfish. Leave Move timing checked to test both signals, or uncheck it to isolate Stockfish alongside moves. Check answers.csv after predicting. The original file number maps to both prediction CSVs.

The built-in Timed blitz demo and in-app benchmark use 1,400 nodes. These external reference and game files use 42,000 nodes on the same positions. The browser reads saved evaluations and does not run Stockfish itself. For custom PGNs, use uv run --script analyze.py input.pgn output.pgn --nodes 42000 with Stockfish 16 installed. Use matching settings for references and queries.""",
    )
