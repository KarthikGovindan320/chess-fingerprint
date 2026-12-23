"""Add per-move Stockfish choice annotations to PGNs. No network access."""

# /// script
# requires-python = ">=3.10"
# dependencies = ["chess==1.11.2"]
# ///
import argparse, multiprocessing as mp, shutil, subprocess, atexit, time, re
from pathlib import Path
import chess, chess.pgn


def init(binary, budget):
    global sf, nodes
    nodes = budget
    sf = subprocess.Popen(
        [binary], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1
    )
    atexit.register(sf.terminate)
    send("uci")
    until("uciok")
    send("setoption name Hash value 1")
    send("setoption name Threads value 1")
    send("setoption name MultiPV value 2")
    send("isready")
    until("readyok")


def send(s):
    sf.stdin.write(s + "\n")
    sf.stdin.flush()


def until(token):
    for line in sf.stdout:
        if line.startswith(token):
            return
    raise RuntimeError("Stockfish terminated unexpectedly")


def evaluate(board, move):
    # Reset before each position to prevent dependence on previous games.
    send("ucinewgame")
    send("position fen " + board.fen())
    send(f"go nodes {nodes}")
    lines = {}
    for line in sf.stdout:
        if line.startswith("bestmove"):
            break
        if " multipv " not in line or " pv " not in line:
            continue
        words = line.split()
        i = words.index("score")
        score = int(words[i + 2])
        if words[i + 1] == "mate":
            score = 10000 if score > 0 else -10000
        lines[int(words[words.index("multipv") + 1])] = (
            words[words.index("pv") + 1],
            score,
        )
    if len(lines) < 2:
        return None
    best, second = lines[1], lines[2]
    rank = 1 if move.uci() == best[0] else 2 if move.uci() == second[0] else 3
    return f"[%choice {rank},{max(0, min(999, best[1] - second[1]))},{max(-999, min(999, best[1]))}]"


def analyze(task):
    game, sides = task
    board = game.board()
    for i, node in enumerate(game.mainline()):
        if i >= 56:
            break
        if i % 2 in sides and i // 2 in (6, 8, 10, 12, 14, 16, 18, 21, 24, 27):
            tag = evaluate(board, node.move)
            if tag:
                node.comment = (
                    re.sub(r"\[%choice [^\]]*\]", "", node.comment) + " " + tag
                ).strip()
        board.push(node.move)
    return game.accept(
        chess.pgn.StringExporter(
            headers=True, variations=False, comments=True, columns=None
        )
    )


def tasks(f, tagged):
    while (g := chess.pgn.read_game(f)) is not None:
        if g.errors:
            raise ValueError(g.errors)
        sides = [
            i
            for i, k in enumerate(["White", "Black"])
            if not tagged or g.headers[k] != "?"
        ]
        yield g, sides or [0, 1]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument(
        "--engine", default=shutil.which("stockfish") or "/usr/games/stockfish"
    )
    parser.add_argument(
        "--nodes",
        type=int,
        default=1400,
        help="Stockfish nodes per position. Use the same value on both archives.",
    )
    parser.add_argument("--jobs", type=int, default=4)
    parser.add_argument(
        "--labeled-only",
        action="store_true",
        help="Skip sides with a ? name in reference files",
    )
    args = parser.parse_args()
    if not shutil.which(args.engine):
        parser.error("Stockfish not found. Provide --engine /path/to/stockfish")
    if args.nodes < 100:
        parser.error("--nodes must be at least 100")
    if args.jobs < 1:
        parser.error("--jobs must be positive")
    if args.source.resolve() == args.output.resolve():
        parser.error("Choose a separate output file.")
    start = time.time()
    with (
        args.source.open(encoding="utf-8-sig") as f,
        args.output.open("w") as out,
        mp.Pool(args.jobs, init, (args.engine, args.nodes)) as workers,
    ):
        n = 0
        for n, pgn in enumerate(
            workers.imap(analyze, tasks(f, args.labeled_only), chunksize=4), 1
        ):
            print(pgn, file=out, end="\n\n")
            if n % 100 == 0:
                print(n, round(time.time() - start, 1), flush=True)
        print("Complete", n, round(time.time() - start, 1))
