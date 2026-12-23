"""Run inside a fresh training directory with the neural sources and zstd."""

import subprocess as sp
from pathlib import Path

sp.run(["g++", "-O3", "parse.cpp", "-o", "parse"], check=True)
for month in ("01", "02", "03"):
    url = f"https://database.lichess.org/standard/lichess_db_standard_rated_2015-{month}.pgn.zst"
    path = Path(month + ".zst")
    if not path.exists():
        sp.run(
            ["curl", "-fLsS", "--retry", "3", url, "-o", month + ".part"], check=True
        )
        Path(month + ".part").rename(path)
    sp.run(
        ["bash", "-o", "pipefail", "-c", f"zstd -dc {path} | ./parse {month}"],
        check=True,
    )
sp.run(["python", "dataset.py"], check=True)
