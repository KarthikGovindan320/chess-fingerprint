// Each observation is a choice made by the target side in a specific context.
export function choices([side, text], skip = 0) {
  const moves = text.replace(/[+#]/g, '').split(' '),
    out = []
  for (let i = side + skip * 2; i < moves.length; i += 2) {
    const m = moves[i]
    if (i < 18) out.push(['o' + moves.slice(0, i).join(' '), m, 1])
    if (i < 26) out.push(['t' + i, m, 0.19])
    out.push(['p' + side + '-' + Math.min(3, Math.floor(i / 20)), m, 0.08])
  }
  return out
}
export function fit(groups) {
  const counts = {}
  groups.forEach((games, j) =>
    games.forEach((game) => {
      for (const [k, m] of choices(game)) {
        const row = (counts[k] ??= {})
        for (const x of ['total', m]) (row[x] ??= Array(groups.length).fill(0))[j]++
      }
    }),
  )
  const weights = {}
  const sum = (a) => a.reduce((x, y) => x + y, 0)
  for (const [k, row] of Object.entries(counts)) {
    const n = sum(row.total)
    if (n < 6) continue
    const prior = k.startsWith('o') ? 5 : 200
    for (const [m, v] of Object.entries(row)) {
      if (m === 'total' || sum(v) < 3) continue
      const p = sum(v) / n
      weights[k + ':' + m] = v.map((x, j) =>
        Math.round(100 * Math.log((x / p + prior) / (row.total[j] + prior))),
      )
    }
  }
  return weights
}
export function rank(weights, size, games, skip = 0) {
  const scores = Array.from({ length: size }, (_, id) => ({ id, value: 0, signals: {} }))
  for (const game of games)
    for (const [k, m, w] of choices(game, skip)) {
      const v = weights[k + ':' + m]
      if (!v) continue
      for (const s of scores) {
        const d = (v[s.id] * w) / 100
        s.value += d
        if (k[0] === 'o') {
          const label = (k.slice(1) + ' ' + m).trim()
          s.signals[label] = (s.signals[label] || 0) + d
        }
      }
    }
  return scores.sort((a, b) => b.value - a.value)
}
