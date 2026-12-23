import fs from 'node:fs'
import { fit, rank } from './model.js'
import { Chess } from 'chess.js'
const rows = Object.values(JSON.parse(fs.readFileSync('data/games.json')))
const train = rows.map((r) => r[0]),
  test = rows.map((r) => r[1])
const weights = fit(train)
for (const group of test)
  for (const [, moves] of group) {
    const chess = new Chess()
    for (const m of moves.split(' ')) chess.move(m)
  }
const benchmark = (skip) =>
  [1, 5, 10].map((n) => {
    let hits = 0,
      total = 0,
      top3 = 0
    test.forEach((games, j) => {
      for (let i = 0; i + n <= games.length; i += n) {
        const pos = rank(weights, rows.length, games.slice(i, i + n), skip).findIndex(
          (s) => s.id === j,
        )
        hits += pos === 0
        top3 += pos < 3
        total++
      }
    })
    return { n, hits, total, top3 }
  })
const stats = benchmark(0),
  late = benchmark(10)
console.log(stats, late)
fs.writeFileSync(
  'model.json',
  JSON.stringify({ weights, test, stats, late, counts: train.map((g) => g.length) }),
)
