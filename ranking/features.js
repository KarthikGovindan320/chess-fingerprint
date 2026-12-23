import { dot, mean, unit } from '../neural/inference.js'

// Compare the target's choices in order and as sets to retain transpositions.
export function describe([side, line], x, y) {
  const all = line.replace(/[+#]/g, '').split(' ')
  const own = all.filter((_, i) => i % 2 === side)
  const first = own.slice(0, 12)
  const pawns = first.filter((m) => /^[a-h]/.test(m)).sort()
  const keys = []
  for (let i = 0; i < first.length; i++) {
    const m = first[i]
    keys.push([0, all.slice(0, 2 * i + side).join(' '), m])
    keys.push([1, first.slice(0, i).join(' '), m])
    keys.push([2, i, m], [3, '', m])
    if (i >= 1) keys.push([4, first[i - 1], m])
    if (i >= 2) keys.push([5, first.slice(i - 2, i).join(' '), m])
  }
  for (const m of own.slice(12, 45)) keys.push([6, '', m])
  for (const m of pawns) keys.push([7, '', m])
  return {
    side,
    x,
    y,
    first,
    pawns,
    keys: keys.map(([k, c, m]) => [k, k + '|' + c, k + '|' + c + '|' + m]),
  }
}
function profile(rows) {
  const counts = new Map()
  for (const g of rows)
    for (const [, a, b] of g.keys) {
      counts.set(a, (counts.get(a) || 0) + 1)
      counts.set(b, (counts.get(b) || 0) + 1)
    }
  return { rows, counts, x: mean(rows.map((r) => r.x)), y: mean(rows.map((r) => r.y)) }
}
function neighbors(values) {
  values.sort((a, b) => b - a)
  return [values[0], values.slice(0, 5).reduce((a, b) => a + b, 0) / Math.min(values.length, 5)]
}
export function compare(groups) {
  const ps = groups.map(profile)
  const centerX = mean(ps.map((p) => p.x)),
    centerY = mean(ps.map((p) => p.y))
  const subtract = (a, b) => a.map((v, i) => v - b[i])
  const pooled = new Map()
  for (const p of ps) {
    p.cx = unit(subtract(p.x, centerX))
    p.cy = unit(subtract(p.y, centerY))
    for (const [key, n] of p.counts) pooled.set(key, (pooled.get(key) || 0) + n)
  }
  return (game) => {
    const x = subtract(game.x, centerX),
      y = subtract(game.y, centerY)
    return ps.map((p) => {
      const freq = Array(8).fill(0),
        hits = Array(8).fill(0)
      for (const [k, a, b] of game.keys) {
        const n = pooled.get(b)
        if (!n) continue
        const prior = [2, 4, 25, 200, 10, 5, 600, 100][k]
        const v = p.counts.get(b) || 0
        freq[k] += Math.log(((v * pooled.get(a)) / n + prior) / ((p.counts.get(a) || 0) + prior))
        if (v) hits[k]++
      }
      const xs = [],
        ys = [],
        overlap = [],
        pawns = []
      for (const r of p.rows) {
        xs.push(dot(game.x, r.x))
        ys.push(dot(game.y, r.y))
        overlap.push(game.first.filter((m) => r.first.includes(m)).length)
        pawns.push(game.pawns.filter((m) => r.pawns.includes(m)).length)
      }
      return [
        ...freq,
        ...hits,
        ...neighbors(overlap),
        ...neighbors(pawns),
        dot(x, p.cx),
        dot(x, p.x),
        ...neighbors(xs),
        dot(y, p.cy),
        dot(y, p.y),
        ...neighbors(ys),
      ]
    })
  }
}
