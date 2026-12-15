# Move timing and Stockfish

Open index.html, choose **Identify a game**, then **Timed blitz demo**. Once the profiles are ready, click **Draw random game** and **Identify player**. Toggle Move timing and Stockfish independently before revealing the answer. The app works offline. The 350 games are sampled without replacement until the pool is exhausted.

For an external blind test, build fingerprints with reference.pgn in the kit. Select one file from games, set the color indicated by its filename and compare with answers.csv after predicting. The filenames are shuffled. The individual predictions in timed.csv use the original file numbers in answers.csv.

### Bring your own games

Use **Identify a game** for these features. Plain PGNs still receive the moves-only score. Preserve mainline comments on export. The timing reader uses elapsed seconds from `[%emt H:MM:SS.s]`, or the change in successive `[%clk H:MM:SS.s]` readings for the same player plus the increment from a simple TimeControl header such as 180 or 180+2. Missing readings break a clock interval. The first turn is ignored. Each profile needs at least eight eligible games at the same control and each timed game needs ten measured moves. Untagged games cannot be retroactively timed.

For Stockfish, use the included analyzer on both files before importing. With Stockfish and uv installed, run these commands from the helper directory. This downloads the Python chess library if needed. The analyzer runs locally. A separate Stockfish executable is required. Pass `--engine /path/to/stockfish` when it is outside PATH.

```sh
uv run --script analyze.py archive.pgn archive-scored.pgn
uv run --script analyze.py new.pgn new-scored.pgn
```

Alternatively install `chess==1.11.2` in a Python environment and run `python analyze.py` with the same arguments. Use UTF-8 standard chess PGNs. Use matching engine versions. The helper writes a mainline PGN without side variations and preserves clock tags. It adds `[%choice rank,gap,score]` with rank 1, 2, or 3 for outside the first two choices, the gap between the two lines in centipawns and the top evaluation from the player's perspective. The last two fields are clipped at 999 in magnitude. Ordinary evaluation comments alone do not provide a second candidate move.

### Test design

We used the public Chess.com monthly PGN archives for hikaru, danielnaroditsky, nihalsarin, gmjoey1, jospem, blitzstream and hansontwitch. We selected active accounts with enough three-minute games without increment. The same roster was used for all four scoring configurations. We excluded games between roster members, short games and repeated first 32 plies. We sampled evenly in time within each month, 100 reference games per player in January 2024 and 50 queries in February 2024. Each query was scored once per configuration against all seven names. Only the selected side's clocks and decisions are used. No query names, times of day, ratings, dates, or results enter scoring. The network and move-ranking weights are unchanged.

Timing uses log durations, pause and fast-move frequencies, phase averages and changes in pace over turns 2–40. The Stockfish 16 analysis uses two lines, one thread, a reset before each position and 1,400 nodes at turns 7, 9, 11, 13, 15, 17, 19, 22, 25 and 28 when available. We record first- and top-two choice frequencies overall and in close, clear, balanced, early and later decisions. At least four decisions are required per game and eight eligible games per candidate. This is shallow analysis. It does not measure the true quality of play.

Each channel fits a separate regularized linear discriminant on reference features, with pooled within-player covariance, equal priors and diagonal regularization of 0.35 after standardization. The selected channels' scores add to the move model. Missing channels add zero for every candidate and are disabled in the UI. Middlegame-only mode bypasses both. Ranking percentages are relative weights. The default of timing on and Stockfish off was chosen after this comparison.

| Three-minute test | First choice | Top three |
|---|---:|---:|
| Moves | 197/350 | 290/350 |
| Moves + timing | 231/350 | 309/350 |
| Moves + Stockfish | 194/350 | 285/350 |
| All three | 226/350 | 307/350 |

Timing improved six accounts and reduced correct predictions on one. The original seven-master benchmark lacks clocks. Applying Stockfish there changed first choices from 74 to 73 correct out of 140, and top-three hits from 115 to 117. Changes of a few games are inconclusive. Results may vary with player pool, platform, time control and search budget.

### Reproduction from the project root

Use the pinned chess library and Stockfish 16. Monthly archive contents can change. The application bundles the original blitz reference features and anonymous query PGNs for offline replay.

```sh
bash evidence/fetch.sh
python3 evidence/clock_set.py
python3 evidence/analyze.py data/timed-input.pgn data/timed-engine.pgn --labeled-only
node evidence/pack.js
node evidence/benchmark.js timed
# After generating the original benchmark with demo/kit.py
cat data/kit/reference-3500.pgn data/singles/*.pgn > data/master-input.pgn
python3 evidence/analyze.py data/master-input.pgn data/master-engine.pgn --labeled-only
node evidence/benchmark.js master
npm run build
node evidence/test.js
python3 evidence/kit.py
```

### Deeper Stockfish comparison

We repeated the full timed benchmark at 42,000 nodes per position, changing only the search budget. Both runs used Stockfish 16 and the same 700 references and 350 anonymous test games. In 70 positions (turn 13 of every fifth test game) median reported depth on the second principal variation increased from 6 to 12 plies. The classification of 1,392 of 3,385 target decisions changed between first, second and outside the first two engine choices.

| First-choice accuracy | 1,400 nodes | 42,000 nodes |
| --- | ---: | ---: |
| Moves + engine | 194/350 | 192/350 |
| Moves + timing + engine | 226/350 | 226/350 |

With timing, deeper analysis corrected 15 misses and spoiled 15 hits. Without timing, it corrected eight and spoiled ten. Timing plus moves alone remained ahead at 231/350. This comparison tests the existing decision features on this group, without retraining the underlying move classifier. It cannot establish that search depth never helps.

Run the following in the project root after preparing the timed data and original benchmark. Use the same Stockfish version, Python environment and CPU settings for both runs.

```sh
python3 evidence/analyze.py data/timed-input.pgn data/timed-42000-engine.pgn --nodes 42000 --labeled-only
node evidence/benchmark.js timed timed-42000
python3 evidence/depth_check.py --sample
python3 evidence/depth_check.py
python3 evidence/deep_kit.py
```
