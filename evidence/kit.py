import csv, json, io, random, zipfile
from pathlib import Path

demo = json.loads(Path("evidence/blitz.json").read_text())
order = list(enumerate(demo["tests"], 1))
random.Random(867).shuffle(order)
with zipfile.ZipFile("data/Chessprint-timed.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write("index.html")
    for f in ["analyze.py", "README.md", "timed.csv", "master.csv"]:
        z.write("evidence/" + f, f)
    games = Path("data/timed-engine.pgn").read_text().strip().split("\n\n[Event ")
    assert len(games) == 1050
    z.writestr("reference.pgn", "\n\n[Event ".join(games[:700]) + "\n\n")
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["game", "actual", "original file number"])
    for i, (source, record) in enumerate(order, 1):
        name = f"{i:03}-{'black' if record['side'] else 'white'}.pgn"
        z.writestr("games/" + name, record["pgn"] + "\n")
        writer.writerow([name, record["name"], source])
    z.writestr("answers.csv", output.getvalue())
