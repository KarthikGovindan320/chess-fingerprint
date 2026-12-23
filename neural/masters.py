import numpy as np, json, re


def token(m):
    if m.startswith("O-O"):
        return 770 if m.startswith("O-O-O") else 769
    f, r = re.findall("([a-h])([1-8])", m)[-1]
    return (
        1
        + ("NBRQK".find(m[0]) + 1) * 64
        + (int(r) - 1) * 8
        + ord(f)
        - 97
        + 384 * ("x" in m)
    )


rows = json.load(open("data/games.json"))
for s in (0, 1):
    out = []
    for j, (train, test) in enumerate(rows.values()):
        for side, line in (train, test)[s]:
            v = [token(m) for m in line.split()[side:96:2]]
            out.append([side] + v + [0] * (48 - len(v)) + [j])
    np.save("data/masters" + str(s), np.array(out, dtype=np.int16))
