# Personal move prediction

In **Identify a game**, use the timed blitz demo or enroll a labeled PGN archive. Identify one separate game. The panel below the board starts on the target's 11th turn. Pick a candidate, use the replay controls to visit any target decision, then reveal the move. The selected profile affects the forecast only. **Move prediction** in the ranking options evaluates all candidates independently.

## How the prediction works

A five-layer residual convolutional network scores legal source and destination pairs from the board and previous move, oriented to the moving side. The rules library supplies legal moves, including castling and en passant. Underpromotions share the queen promotion's score with a fixed five-logit penalty. The network trained on both sides of 9,600 historical games for ten epochs on a Colab T4. The remaining 2,400 historical games determined the checkpoint by validation loss. Exact move validation accuracy was 39.14% on 190,579 decisions.

The pooled forecast smooths reference replies to the same position with six virtual observations from the network. Each player has a separate statistical profile. It adjusts the pooled distribution using piece destinations, captures and checks by phase and color, then blends in replies with the same friendly setup and exact board. Reference position tables cover turns 1–16. Style counts cover the whole game. This adaptation is local and does not retrain neural weights. Sparse profiles tend toward the pooled prediction.

Identification sums the log ratio of personal to pooled probability for the observed target moves, through turn 48. The optional ranking signal adds half this sum to the existing ranker. The new and old scores share opening information. The skip-opening specialist disables supplementary signals. Next-move evaluation uses the correct profile by design. Identification never receives the correct profile.

## Reproduce

With dependencies installed, run `node policy/benchmark.js` from the project root to regenerate results.json and games.csv from the bundled blitz archive. Each game gets one vote for identity. Each decision with at least two legal moves gets one vote for forecasting. Loss is mean negative log probability in natural units. The benchmark checks that reference and test prefixes of 32 plies do not overlap.

To retrain with the historical archive, first prepare data/earlier.json via demo/chronology.py. Run `node policy/exclude.js` and `python policy/prepare.py` with python-chess installed. The preparation removes matching blitz prefixes, deduplicates games, and shuffles with seed 73. Put data/p0.gz through data/p4.gz beside train.py on a CUDA machine with PyTorch and NumPy. Run `python train.py` there and copy weights.json back into policy/. Run `npm run build` and `node evidence/test.js` to verify the offline UI.
