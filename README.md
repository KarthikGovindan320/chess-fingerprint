# Chessprint

**[Play the live demo](https://chessprint-639026421453.asia-south1.run.app/)** · [Download the offline version](index.html)

Can you tell who played Black from one anonymous chess game?

I tried it with seven Chess.com accounts. On the first game, the model picked gmjoey1. I switched on move timing and it changed its pick to hikaru. That was the right call. On 12 other games the clock talked it out of a correct answer.

Choose **Try one blitz game** to draw a random game and see the model's pick. Toggle **Move timing** before revealing the answer. To predict the next move, pick a player below the board and click **Reveal move**.

The live demo runs the models in your browser. Imported games stay in the tab. For offline use, open [index.html](index.html) on GitHub, click **Download raw file** and open the saved file in a browser.

![Chessprint replaying the first blitz game with Black as the target and move timing enabled](assets/blitz.png)

## What worked

I used 100 January 2024 games per account as references and 50 February games per account for testing. Each prediction used one game. All games were three-minute blitz without increment. I removed player names from the queries and excluded games between candidates and repeats of the first 16 full moves.

| What the model used | Correct first picks | Accuracy |
| --- | ---: | ---: |
| Moves | 197 / 350 | 56.3% |
| Moves and clock times | 231 / 350 | 66.0% |
| Moves, clock times and Stockfish | 226 / 350 | 64.6% |
| Moves, clock times and personalized move prediction | 222 / 350 | 63.4% |

The clock fixed 46 mistakes and introduced 12. I also increased Stockfish's search budget from 1,400 to 42,000 nodes per sampled position. With timing enabled that fixed 15 mistakes and introduced another 15. You can compare the [original guesses](evidence/timed.csv) with the [deeper search](evidence/timed-42000.csv) and the [personalized forecasts](policy/games.csv).

The right answer was always one of seven accounts. I used these same 350 games to compare versions and decide which options to turn on by default. The percentages beside names in the app are relative scores. Chessprint will still pick someone if the real player is missing from the list.

## Try your own games

Export labeled games from ChessBase as PGN, keeping clock comments if available. Use **Identify a game** to build the reference database. Load a separate PGN and choose the side to identify. The app checks for repeated games and runs locally. Close the tab to clear your imported profiles.

For a clean test, build your database first and then play a new game. If you only have moves, leave timing off. The app can read Stockfish annotations from the [analysis helper](evidence/README.md).

## Run from source

Use Node.js 22.12 or newer and Chrome. Set `CHROME_PATH` if Chrome is outside `/usr/bin/google-chrome`.

```sh
npm ci
npm run build
npm test
npm run benchmark
```

The benchmark replays all 350 blitz games and writes [results](policy/results.json) and [per-game predictions](policy/games.csv). It uses the bundled models and needs no GPU.

- [Training notes](EXPERIMENTS.md) cover the 4,096-account Lichess model, the opening experiments and the master archives.
- [Clock and engine tests](evidence/README.md) explain the public Chess.com data and Stockfish settings.
- [Move prediction](policy/README.md) describes the neural network and how it adapts to an uploaded player.

## Deploy to Cloud Run

With dependencies installed and the Google Cloud CLI set to your intended project, run `./deploy/run.sh`. It builds a public service named `chessprint` in `asia-south1` by default. Set `REGION` to choose another region. The build uploads only the standalone page, icon, Dockerfile and nginx configuration. Instances scale to zero when idle. Cloud Build, image storage and traffic can incur charges.

Run `node deploy/check.js https://YOUR-SERVICE-URL` to verify the live demo in a fresh mobile-sized browser session.

## Credits

The idea came from ChessTrojan’s video title *I Built an AI That Can Identify Any Chess Player*. This is my own experiment. The games come from [Chess.com](https://www.chess.com/news/view/published-data-api), [Lichess](https://database.lichess.org/) and [PGN Mentor](https://www.pgnmentor.com/files.html).

Chess rules by [chess.js](https://github.com/jhlywa/chess.js). Pieces by [Cburnett](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces) via chessboard-element under [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/). Space Grotesk and IBM Plex Mono are distributed by Fontsource under the SIL Open Font License.
