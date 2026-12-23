import json, random, pathlib

data = json.load(open("data/games.json"))
names = [
    "Viswanathan Anand",
    "Mikhail Botvinnik",
    "José Capablanca",
    "Magnus Carlsen",
    "Bobby Fischer",
    "Anatoly Karpov",
    "Garry Kasparov",
    "Vladimir Kramnik",
    "Paul Morphy",
    "Hikaru Nakamura",
    "Judit Polgár",
    "Mikhail Tal",
]


def pgn(side, text, name="?"):
    moves = " ".join(
        (str(i // 2 + 1) + ". " if i % 2 == 0 else "") + m
        for i, m in enumerate(text.split())
    )
    return f'[Event "Chessprint"]\n[White "{name if side == 0 else "?"}"]\n[Black "{name if side == 1 else "?"}"]\n[Result "*"]\n\n{moves} *\n\n'


out = []
used = set()
for name, (train, test) in zip(names, data.values()):
    random.Random(143).shuffle(train)
    n = 0
    for s, t in train:
        if t in used:
            continue
        used.add(t)
        out.append(pgn(s, t, name))
        n += 1
        if n == 100:
            break
random.Random(77).shuffle(out)
pathlib.Path("demo/reference.pgn").write_text("".join(out))
for i, k in enumerate([4, 3, 6, 10, 11, 0]):
    side, t = list(data.values())[k][1][[3, 7, 2, 0, 0, 0][i]]
    assert t not in used
    pathlib.Path(
        f"demo/game-{i + 1}-" + ("black" if side else "white") + ".pgn"
    ).write_text(pgn(side, t))
