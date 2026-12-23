import numpy as np, subprocess, re, json, random
from pathlib import Path

r = Path("roster.txt").read_text().splitlines()
counts = np.bincount(np.load("2.npy")[:, -1])
ids = random.Random(24).sample(np.where(counts >= 100)[0].tolist(), 32)
games = {r[i]: [] for i in ids}
with subprocess.Popen(["zstd", "-dc", "03.zst"], stdout=subprocess.PIPE) as proc:
    for line in proc.stdout:
        if line.startswith(b'[White "'):
            w = line.split(b'"')[1].decode()
        if line.startswith(b'[Black "'):
            b = line.split(b'"')[1].decode()
        if line.startswith(b"1. ") and (w in games or b in games):
            moves = re.sub(r"\{[^}]*\}|\d+\.+|[!?]", " ", line.decode()).split()[:-1]
            if len(moves) < 32:
                continue
            for s, name in enumerate([w, b]):
                if name in games and len(games[name]) < 30:
                    games[name].append([s, " ".join(moves)])
            if all(len(x) == 30 for x in games.values()):
                break
    proc.terminate()
Path("samples.json").write_text(json.dumps({r.index(k): v for k, v in games.items()}))
