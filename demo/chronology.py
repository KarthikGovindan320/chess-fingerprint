# Chronological player-level test. Only use known dates and deduplicate across archives.
import zipfile, re, random, json, glob
from pathlib import Path

rows = json.load(open("data/games.json"))
pool = []
for name, (train, _) in rows.items():
    z = zipfile.ZipFile("data/" + name + ".zip")
    available = {t: s for s, t in train}
    games = []
    for g in (
        z.read(z.namelist()[0]).decode("latin1").replace("\r", "").split("[Event ")[1:]
    ):
        date = re.search(r'\[Date "(\d{4}\.\d\d\.\d\d)"\]', g)
        if not date:
            continue
        moves = (
            re.sub(r"\{[^}]*\}|\d+\.+|[!?]|\$\d+", " ", g.split("]")[-1])
            .replace("0-0", "O-O")
            .split()
        )
        if moves and moves[-1] in ["1-0", "0-1", "1/2-1/2", "*"]:
            moves.pop()
        text = " ".join(moves)
        if text in available:
            games.append([date[1], available.pop(text), text])
    games.sort()
    print(name, len(games))
    if len(games) >= 150:
        pool.append(games)
used = set()
for games in pool:
    for date, s, t in games[-20:]:
        used.add(" ".join(t.split()[:32]))
result = []
for games in pool:
    test = games[-20:]
    ref = [
        g
        for g in games
        if g[0] < test[0][0] and " ".join(g[2].split()[:32]) not in used
    ][-100:]
    assert len(ref) == 100
    result.append([ref, test])
# Reserve the entire reference and evaluation window before learning weights.
held = {tuple(t.split()[:32]) for pair in result for group in pair for _, _, t in group}
earlier = [
    [[s, t] for d, s, t in games if d < ref[0][0] and tuple(t.split()[:32]) not in held]
    for games, (ref, _) in zip(pool, result)
]
print([len(g) for g in earlier])
Path("data/earlier.json").write_text(json.dumps(earlier))
Path("data/chrono.json").write_text(json.dumps(result))
