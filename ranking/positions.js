import { Chess } from 'chess.js'

// Board keys let different move orders arrive at the same decision.
export function positions([side, line]) {
  const board = new Chess()
  const moves = line.split(' ').slice(0, 32),
    choices = []
  for (let i = 0; i < moves.length; i++) {
    const before = board.fen().split(' ')
    const m = board.move(moves[i])
    if (i % 2 !== side) continue
    const pieces = before[0].replace(/[1-8]/g, (n) => '.'.repeat(+n)).replaceAll('/', '')
    const friendly = side ? /[^a-z]/g : /[^A-Z]/g
    const own = pieces.replace(friendly, '.')
    const pawns = pieces.replace(/[^Pp]/g, '.')
    const action = m.from + m.to + (m.promotion || '')
    choices.push([before.slice(0, 4).join(' '), own, pawns, action])
  }
  return choices
}

// Conditional log evidence for the actual reply versus a pooled repertoire.
// Use both exact positions and abstractions when the exact position is new.
export function positionModel(groups) {
  function counts(rows) {
    const table = new Map()
    for (const row of rows)
      for (const [ply, p] of row.board.entries()) {
        for (const [j, key] of [p[0], p[1], p[2], ply, p[3].slice(0, 2)].entries()) {
          const k = j + '|' + key
          let c = table.get(k)
          if (!c) table.set(k, (c = { total: 0, replies: new Map() }))
          c.total++
          c.replies.set(p[3], (c.replies.get(p[3]) || 0) + 1)
        }
      }
    return table
  }
  const tables = groups.map(counts)
  const pool = counts(groups.flat())
  return (g) => {
    const observed = []
    for (const [ply, p] of g.board.entries()) {
      for (const [j, key] of [p[0], p[1], p[2], ply, p[3].slice(0, 2)].entries()) {
        const k = j + '|' + key
        const all = pool.get(k)
        if (!all) continue
        const v = all.replies.get(p[3]) || 0
        const prior = (v + 0.5) / (all.total + 1)
        observed.push([j, k, p[3], prior, ply, v])
      }
    }
    return tables.map((t) => {
      const stats = Array(30).fill(0)
      for (const [j, k, move, base, ply, total] of observed) {
        const c = t.get(k)
        if (!c) continue
        const n = c.replies.get(move) || 0
        for (let i = 0; i < 3; i++) {
          const a = [0.5, 4, 32][i]
          stats[i * 5 + j] += Math.log((n / base + a) / (c.total + a))
        }
        if (n) {
          stats[15 + j] += Math.log1p(n)
          stats[20 + j] = Math.max(stats[20 + j], ply + 1)
          stats[25 + j] += 1 / Math.sqrt(total)
        }
      }
      return stats
    })
  }
}
