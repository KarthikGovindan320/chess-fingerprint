import hashlib, json, zipfile, re, random, urllib.request, pathlib

root = pathlib.Path("data")
root.mkdir(exist_ok=True)
rows = {}
for name in "Anand Botvinnik Capablanca Carlsen Fischer Karpov Kasparov Kramnik Morphy Nakamura PolgarJ Tal".split():
    path = root / (name + ".zip")
    if not path.exists():
        urllib.request.urlretrieve(
            "https://www.pgnmentor.com/players/" + path.name, path
        )
    z = zipfile.ZipFile(path)
    games = {}
    for g in (
        z.read(z.namelist()[0]).decode("latin1").replace("\r", "").split("[Event ")[1:]
    ):
        tags = dict(re.findall(r'\[(\w+) "(.*?)"\]', g))
        if "FEN" in tags:
            continue
        key = {"Morphy": "Morphy, Paul", "PolgarJ": "Polgar,J"}.get(
            name, name + ","
        ).replace(" ", "")
        sides = [
            i
            for i, c in enumerate(["White", "Black"])
            if tags.get(c, "").replace(" ", "").startswith(key)
        ]
        if len(sides) != 1:
            continue
        moves = (
            re.sub(r"\{[^}]*\}|\d+\.+|[!?]|\$\d+", " ", g.split("]")[-1])
            .replace("0-0", "O-O")
            .split()
        )
        if moves and moves[-1] in ["1-0", "0-1", "1/2-1/2", "*"]:
            moves.pop()
        if len(moves) < 32 or any(
            not re.fullmatch("[KQRBNOa-h1-8x=+#-]+", m) for m in moves
        ):
            continue
        h = hashlib.sha256(" ".join(moves[:32]).replace("+", "").encode()).hexdigest()
        games[h] = [sides[0], " ".join(moves)]
    test = [v for h, v in games.items() if int(h, 16) % 4 == 0]
    train = [v for h, v in games.items() if int(h, 16) % 4 != 0]
    random.Random(42).shuffle(test)
    print(name, len(train), len(test))
    rows[name] = [train, test[:40]]
json.dump(rows, open(root / "games.json", "w"))
