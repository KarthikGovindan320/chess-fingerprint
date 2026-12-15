#!/bin/bash
set -eu
mkdir -p data/clock
for name in hikaru danielnaroditsky nihalsarin gmjoey1 jospem blitzstream hansontwitch; do
  for month in 01 02; do
    path=data/clock/$name-$month.pgn
    if [ ! -f "$path" ]; then
      curl -fsSL --max-time 45 -A 'Chessprint offline chess research' "https://api.chess.com/pub/player/$name/games/2024/$month/pgn" -o "$path" || continue
    fi
    echo "$name $month $(grep -c 'TimeControl "180"' "$path")"
  done
done
