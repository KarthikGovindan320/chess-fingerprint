import numpy as np
from collections import Counter
from pathlib import Path


def read(m):
    a = np.memmap(
        m + ".bin",
        dtype=np.dtype([("players", "<i4", 2), ("moves", "<u2", 96)]),
        mode="r",
    )
    names = Path(m + ".names").read_text().splitlines()
    return a, names


def make():
    months = [read(m) for m in ("01", "02", "03")]
    freq = Counter()
    for a, names in months[:2]:
        freq.update(dict(zip(names, np.bincount(a["players"].flatten()).tolist())))
    roster = [name for name, n in freq.most_common(4096)]
    Path("roster.txt").write_text("\n".join(roster))
    lookup = {s: i for i, s in enumerate(roster)}
    for i, (a, names) in enumerate(months):
        labels = np.array([lookup.get(s, -1) for s in names])[a["players"]]
        ix, side = np.where(labels >= 0)
        y = labels[ix, side]
        x = a["moves"].reshape(-1, 48, 2)[ix, :, side]
        x = np.column_stack((side, x, y)).astype(np.int16)
        np.save(str(i), x)
        print(i, len(a), len(x), np.unique(ix).size, flush=True)


if __name__ == "__main__":
    make()
