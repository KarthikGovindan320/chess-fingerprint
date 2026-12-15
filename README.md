# Chessprint

Open [index.html](index.html) in a browser. The standalone file includes the trained classifier, chess rules, fonts and replayable test games. No server, API key or GPU is required.

## Personalized move prediction

Select a candidate beneath the replay board in database mode. Compare their top three legal moves with the combined player pool, then reveal the recorded move. [Model details and reproduction](policy/README.md) · [Results](policy/results.json) · [Per-game predictions](policy/games.csv). Personalization improved opening forecasts but lowered single-game identification from 231 to 222 correct out of 350 when combined with timing. The ranking option defaults to off.

## Timed blitz and engine decisions

Choose **Identify a game → Timed blitz demo → Draw random game → Identify player**. Switch timing, Stockfish and move prediction independently. [Setup, Stockfish preparation and benchmark design](evidence/README.md) explain how to compare your own games. The application includes the annotated blitz data. Stockfish itself runs separately for custom PGNs.

## Identify a player from one or more games

1. Open **Identify a game**. Choose one or several ChessBase PGN exports, then **Build fingerprints**. The browser groups both colors by exact player names (case insensitive). Keep names consistent. With only one player, tick **Add 12 demo players for comparison**. Check the roster before predicting. Lower the minimum if necessary.
2. Select a separate game file or paste one game. Pick the side you want to identify. To combine distinct games by one person, load them together and choose the target color for every game. For mixed colors enter the sequence in file order, such as WBBWW. **Identify player** ranks candidates. Names in the query are used only for optional reveal. The score combines move frequencies with two networks. Each evidence card reports its own leader, which may differ from the combined prediction.
3. Toggle **Skip first 10 moves per side** to isolate the specialist. Choose **Identify another game** to reuse the database. Reloading the page clears it.

For a live walkthrough, choose **Use demo database**, then **Draw random game**, **Identify player**, and **Reveal supplied name**. The app draws uniformly without replacement from 480 held-out games until the pool is exhausted. You can independently upload [the same reference database](demo/reference.pgn) and an anonymous game from the demo directory. The filename specifies the target color. The six legacy files were handpicked. Their answers in order are Fischer, Carlsen, Kasparov, Polgár, Tal and Anand.

The importer supports standard PGN, not native CBH or 2CBH files. It requires 16 complete moves from the initial position, skips unsupported reference games, and keeps one record per player per unique first 96 half-moves (or entire shorter game). The same key blocks repeated queries against the archives, including reversed target labels. This checks your supplied database only. The pretrained networks have seen January–February 2015 Lichess games. A partial or altered scoresheet can bypass the key. For a prospective test, freeze the reference files before playing the new game.

### How single-game scoring works

Profiles average unit embeddings by color, using all colors if fewer than two examples are available on that side. The app subtracts the roster mean and compares against normalized player profiles. The single-game model learns a shared linear score from 58 features, including opening replies, repeated move sequences, pawn choices and similarities to individual reference games and player averages. The app replays the first 16 full moves to match the actual board, own pieces and pawn structure across move orders. Opponent moves establish context. With multiple queries, the original 28-feature model adds scores across distinct games. The 58-feature model did worse on the five-game development test (24/28 versus 26/28), so the update applies only to single games. A softmax converts these to relative display weights. They are uncalibrated and may be overconfident when games are correlated. When isolating the specialist, only the selected player’s turns 11–48 enter the network. Some games reach an endgame in this window. Masking the opening cannot remove all traces of the resulting position.

The specialist uses 128-dimensional move embeddings, separate positions for turns 11–13 and five pooled segments. It was trained for 18 epochs on a Colab T4. For reproduction, use the neural training instructions in a separate directory with `MIDDLE=1` set for both training and export. Keep the original ordering of the 4,096 account labels. The exported specialist files belong in middle/. Run `python3 demo/prepare.py` after the classic data preparation to regenerate the example PGNs. Run `python3 demo/chronology.py && node demo/benchmark.js` for the later-game test and `node demo/evaluate.js` for the 12-player demo test.

### Measured results

| Games per query | Original network, opening masked | Specialist, opening excluded |
| --- | --- | --- |
| 1 | 31/3,515 | 126/3,515 |
| 5 | 107/3,515 | 501/3,515 |
| 10 | 121/3,515 | 628/3,515 |
| 30 | 149/3,515 | 758/3,515 |

These use the same March games and all 4,096 candidates described below. On the original 12-master transfer test the specialist got 78/480 single games, compared with 79/480 for the masked original. The improvement depends on the data.

### PGN database evaluation

Each of seven masters (Anand, Carlsen, Karpov, Kasparov, Kramnik, Nakamura and Polgár) supplied 20 dated test games from the classic training partition. We used the latest 100 or 500 strictly earlier reference games per person, excluding shared test prefixes. Batches are consecutive and disjoint within a row. Different rows reuse the same 140 games.

| Unseen games per query | 100 references each | 500 references each |
| --- | --- | --- |
| 1 | 61/140 | 74/140 |
| 2 | 34/70 | 43/70 |
| 5 | 21/28 | 26/28 |
| 10 | 12/14 | 14/14 |
| 20 | 6/7 | 7/7 |

The earlier heuristic scored 43/140 on the original single-game test. These are development benchmarks. Seven players and 28 five-game groups give limited evidence about performance on another database. The score weights were fitted on older game windows from the same seven players. Those windows exclude the 100-game references and test games. The larger reference set can overlap those older windows. No candidate names, dates or ratings enter the score. On the separate 12-master demo the new model scored 158/480 first and 293/480 top three. The previous ranker got 60/140 and 73/140 on the 100- and 500-reference single-game tests. One additional correct game in each setting does not establish a reliable gain.

The single-game model used 13,440 overlapping training examples from 24 chronological windows each at 100 and 300 references. The last 90 older games per player formed a 630-game validation set used for architecture and epoch selection. The linear model had the lowest validation log loss (1.529, 281 correct). The 32- and 96-unit hidden layers had losses of 1.533 and 1.538. The previous model scored 267 correct. The 140 later games were excluded from fitting, but have been used repeatedly to compare versions.

To regenerate the weights after data preparation, run these commands from the project root with NumPy and PyTorch available. The earlier multi-game ranker uses 45 overlapping training windows and reserves 150 older games per account for regularization selection. The commands below assume the linear architecture wins on the new run as it did in the shipped model.

```sh
python3 demo/chronology.py
seq 0 6 | xargs -P 4 -n 1 node ranking/encode.js
node ranking/episodes.js
python3 ranking/learn.py
seq 0 6 | xargs -P 4 -n 1 node ranking/cache.js
for n in 0 100 300; do
  node ranking/decisions.js "$n"
  gzip -c "data/decisions$n.bin" > "data/$n.gz"
done
(cd data && python3 ../ranking/train_choices.py)
cp data/choice.json ranking/choice.json
python3 ranking/validate.py
npm run build
node demo/benchmark.js
EXTRA=400 node demo/benchmark.js
python3 demo/kit.py
node demo/kit-test.js
```

The single-game kit includes all 140 anonymous PGNs. The separate multi-game kit includes all 28 anonymous five-game files with target colors in their filenames, the reference PGN, the offline app, instructions and a separate key.

## Original neural model

The default mode compares a sample against 4,096 historical Lichess usernames. Try one game and then 5, 10 or 30. Reveal shows the account and its actual rank. The demo includes 32 seeded random accounts with at least 100 eligible March games. Import a PGN to score other games. A player outside the roster still gets a match. No mode verifies a person's identity.

The 1,937,152-parameter PyTorch network trained for 14 epochs on a Colab T4 using the January and February 2015 [Lichess rated standard archives](https://database.lichess.org/). We required 32 half-moves, selected the 4,096 most active accounts, and retained 3,073,445 labeled sides from 2,082,884 games. The network embeds the target's first 48 moves by color, piece, capture and destination, with separate castling symbols. It concatenates embeddings from the first 12 turns with three pooled phase vectors. Three dense layers learn a 256-dimensional unit vector trained against normalized account weights. We randomly mask the first 10 turns in 12% of training examples. No ratings, clocks, names, dates, opponent moves or game results enter the network.

### March 2015 evaluation

Each row takes the first N eligible games of each of 3,515 roster accounts with 30 or more March games, retaining all 4,096 candidates. We average game vectors and rank by dot product. Rows reuse games. The temporal split does not remove repeated lines or recurring opponents. Results describe active accounts in adjacent months. Deliberate disguise, long-term drift and unseen accounts were not tested.

| Games | First | Top ten | First with turns 1–10 masked |
| --- | --- | --- | --- |
| 1 | 705 | 1,555 | 31 |
| 5 | 2,405 | 3,148 | 107 |
| 10 | 2,824 | 3,372 | 121 |
| 30 | 3,094 | 3,456 | 149 |

These counts are for the exported model. We folded batch normalization into dense layers and quantized each weight row to signed 8-bit values. The browser uses a softmax over neural scores for relative display weights. On the 12 masters, we replaced the output head with centered reference-game averages. That scored 129/480, 51/96 and 37/48, lower than the original method. Private profiles use the same prototype approach.

### Reproduce the neural run

1. From the project root, run `python3 prepare.py` and `python3 neural/masters.py` with NumPy installed. Copy the resulting two masters NPY files from data and the sources in neural to a fresh GPU working directory.
2. In that directory, with Python, NumPy, CUDA PyTorch, g++, curl and zstd installed, run `python fetch.py`, then `python -u train.py > run.log`, `python export.py` and `python samples.py`. Training replaces net.pt after each epoch. The saved state contains inference weights only. CUDA results can vary.
3. Copy the resulting net.pt, weights.bin, roster.txt, results.json, fixture.json, run.log and samples.json into neural. Run the build and tests below. The JS tests compare the embedding and top five with a PyTorch fixture and recompute all six masters benchmarks.

## Classic mode

Start with one game, then switch to five and ten before revealing the answer. Select a clue to jump to that move. Toggle **Skip first 10 moves per side** to see how much the model relies on openings. The first masters example is a fixed five-game set. **New mystery** chooses a different player and one of four held-out batches.

**Import PGN** scores standard chess games against the selected roster. For mixed colors, match a player by their exact White or Black tag. Use Event headers for multi-game PGNs. Each game needs at least eight full moves. For a private roster, use **Manage players** to add at least two people with ten or more distinct games apiece. Test with separate games. Imported profiles live only in the current tab. Small rosters with little training data may yield ties. The app always compares within a roster and cannot establish identity or detect impersonation.

## Classic results

| Games per prediction | Correct | Top three | Correct after skipping moves 1–10 |
| --- | --- | --- | --- |
| 1 | 198/480 | 335/480 | 92/480 |
| 5 | 81/96 | 94/96 | 29/96 |
| 10 | 46/48 | 47/48 | 18/48 |

Training uses 12 [PGN Mentor player archives](https://www.pgnmentor.com/files.html). A player-game is a labeled side. A game between two candidates can supply both sides. The dataset builder requires 32 half-moves, deduplicates by the first 32 within each archive, and assigns matching prefixes globally to the same partition by SHA-256. It samples 40 held-out games per player with seed 42. All three rows use the same test games in non-overlapping groups within each row. The demo draws from this test pool. Archive updates can change results. No test against a different time period, platform or unknown players was performed.

The classifier learns how often each player makes a move compared with the pooled roster. It sums smoothed log frequency ratios for opening replies given the line so far, moves by turn, and moves by side and game phase. Only the target side contributes scores. Opponent moves establish opening context. A softmax with temperature 2 gives relative display weights. They are uncalibrated. Opening fashion, era, and time controls may all affect scores. The fingerprint illustration is generated from the move text and has no role in prediction.

## Rebuild

Use Node 22+ and Python 3. Run `npm ci` and `npm run build` to bundle the checked-in model. To retrain the classic model, run `npm run train` before building. This downloads missing ZIPs into data/ and validates the held-out moves with chess.js. Run `npm test` for the browser smoke tests and benchmark verification. Set CHROME_PATH if Chrome is installed outside /usr/bin/google-chrome.

Chess pieces by [Cburnett](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces) via chessboard-element under [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/). Space Grotesk and IBM Plex Mono are distributed by Fontsource under the SIL Open Font License. Chess rules by chess.js (BSD-2-Clause).
