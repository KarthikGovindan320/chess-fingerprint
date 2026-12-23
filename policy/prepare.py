import chess, json, random, gzip, multiprocessing as mp


def rows(line):
    b = chess.Board()
    out = bytearray()
    prev = None
    for san in line.split()[:96]:
        m = b.parse_san(san)
        mirror = 0 if b.turn else 56
        legal = list(b.legal_moves)
        if 1 < len(legal) <= 96:
            row = bytearray(260)
            for s, p in b.piece_map().items():
                row[s ^ mirror] = p.piece_type + 6 * (p.color != b.turn)
            row[64:68] = bytes(
                [
                    prev.from_square ^ mirror if prev else 64,
                    prev.to_square ^ mirror if prev else 64,
                    len(legal),
                    legal.index(m),
                ]
            )
            for j, a in enumerate(legal):
                row[68 + 2 * j] = a.from_square ^ mirror
                row[69 + 2 * j] = (
                    64 + 8 * (a.promotion - 2) + a.to_square % 8
                    if a.promotion
                    else a.to_square ^ mirror
                )
            out.extend(row)
        b.push(m)
        prev = m
    return out


if __name__ == "__main__":
    seen = set(open("data/policy-exclude.txt").read().splitlines())
    games = []
    for group in json.load(open("data/earlier.json")):
        for _, line in group:
            k = " ".join(line.split()[:32])
            if k not in seen:
                games.append(line)
                seen.add(k)
    random.Random(73).shuffle(games)
    print(len(games))
    with mp.Pool(10) as pool:
        for i in range(5):
            batch = games[i * 2400 : (i + 1) * 2400]
            with gzip.open(f"data/p{i}.gz", "wb", compresslevel=2) as f:
                for r in pool.imap(rows, batch, chunksize=10):
                    f.write(r)
            print(i, len(batch))
