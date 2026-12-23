// Clock values are attached to the position AFTER a move. Keep the two clocks separate.
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
const rate = (a, f) => a.filter(f).length / a.length
function seconds(text, tag) {
  const v = text.match(new RegExp('\\[%' + tag + '\\s+(\\d+):(\\d{1,2}):(\\d{1,2}(?:\\.\\d+)?)\\]'))
  return v && +v[2] < 60 && +v[3] < 60 ? 3600 * v[1] + 60 * v[2] + Number(v[3]) : null
}
function pace(samples) {
  if (samples.length < 10) return null
  const t = samples.map((s) => s[1]),
    sorted = [...t].sort((a, b) => a - b)
  const log = (x) => Math.log1p(x)
  const q = (f) => log(sorted[Math.floor(f * (t.length - 1))])
  const avg = mean(t.map(log))
  const phase = (l, h) => {
    const subset = samples.filter(([n]) => n >= l && n < h)
    return subset.length ? mean(subset.map((s) => log(s[1]))) : avg
  }
  return [
    avg,
    q(0.1),
    q(0.25),
    q(0.5),
    q(0.75),
    q(0.9),
    log(mean(t)),
    mean(t.map((x) => (log(x) - avg) ** 2)),
    ...[0.05, 0.35, 0.75, 1.5, 3, 6].map((k) => rate(t, (x) => x <= k)),
    phase(2, 9),
    phase(9, 17),
    phase(17, 26),
    phase(26, 41),
    mean(t.slice(1).map((x, i) => Math.abs(log(x) - log(t[i])))),
  ]
}
function preferences(rows) {
  if (rows.length < 4) return null
  const first = (r) => r.rank === 1,
    near = (r) => r.rank <= 2
  const features = [rate(rows, first), rate(rows, near)]
  for (const filter of [
    (r) => r.gap <= 20,
    (r) => r.gap > 50,
    (r) => Math.abs(r.cp) < 100,
    (r) => r.turn < 15,
    (r) => r.turn >= 15,
  ]) {
    const sub = rows.filter(filter)
    for (const f of [first, near])
      features.push((sub.filter(f).length + 2 * rate(rows, f)) / (sub.length + 2))
  }
  return features
}
export function annotations(comments, control, length) {
  const tc = /^(\d+)(?:\+(\d+))?$/.exec(control || '')
  const inc = tc ? Number(tc[2] || 0) : null
  const byPly = new Map()
  for (const { fen, comment } of comments) {
    const parts = fen.split(' ')
    byPly.set((Number(parts[5]) - 1) * 2 + (parts[1] === 'b' ? 1 : 0), comment)
  }
  return [0, 1].map((side) => {
    let previous = null
    const times = [],
      choices = []
    for (let i = side; i < Math.min(80, length); i += 2) {
      const text = byPly.get(i + 1) || '',
        turn = 1 + (i >> 1)
      const clock = seconds(text, 'clk')
      const spent =
        seconds(text, 'emt') ??
        (inc !== null && previous !== null && clock !== null ? previous + inc - clock : null)
      if (turn > 1 && spent !== null && spent >= -0.05 && spent < 86400)
        times.push([turn, Math.max(0, spent)])
      previous = clock
      const m = text.match(/\[%choice ([123]),(\d{1,3}),(-?\d{1,3})\]/)
      if (m) choices.push({ turn, rank: +m[1], gap: +m[2], cp: +m[3] })
    }
    return {
      timing: pace(times),
      engine: preferences(choices),
      control: tc ? tc[1] + '+' + inc : 'elapsed',
      timed: times.length,
      analyzed: choices.length,
    }
  })
}

// Equal-prior linear discriminant, trained solely on the reference archive.
// Regularize the pooled covariance because timing percentiles are correlated.
function discriminant(groups) {
  if (groups.some((g) => g.length < 8)) return null
  const all = groups.flat(),
    d = all[0].length
  const cols = Array.from({ length: d }, (_, i) => i)
  const mu = cols.map((j) => mean(all.map((x) => x[j])))
  const sd = cols.map((j) => Math.sqrt(mean(all.map((x) => (x[j] - mu[j]) ** 2))) || 1)
  const scale = (x) => x.map((v, j) => Math.max(-4, Math.min(4, (v - mu[j]) / sd[j])))
  const sets = groups.map((g) => g.map(scale))
  const centers = sets.map((g) => cols.map((j) => mean(g.map((x) => x[j]))))
  const residual = sets.flatMap((g, i) => g.map((x) => x.map((v, j) => v - centers[i][j])))
  const mat = cols.map((j) =>
    cols
      .map((k) => mean(residual.map((r) => r[j] * r[k])) + (j === k ? 0.35 : 0))
      .concat(centers.map((c) => c[j])),
  )
  for (const j of cols) {
    const pivot = mat[j][j]
    mat[j] = mat[j].map((v) => v / pivot)
    for (const k of cols)
      if (k !== j) {
        const factor = mat[k][j]
        mat[k] = mat[k].map((v, l) => v - factor * mat[j][l])
      }
  }
  return (x) => {
    const z = scale(x)
    return centers.map((c, i) => cols.reduce((s, j) => s + mat[j][d + i] * (z[j] - 0.5 * c[j]), 0))
  }
}
export function auxiliary(groups) {
  const cache = new Map()
  return (features, kind) => {
    if (!features?.[kind]) return null
    const key = kind === 'timing' ? kind + features.control : kind
    if (!cache.has(key)) {
      const rows = groups.map((g) =>
        g
          .map((r) => r[2])
          .filter((f) => f?.[kind] && (kind !== 'timing' || f.control === features.control))
          .map((f) => f[kind]),
      )
      cache.set(key, discriminant(rows))
    }
    return cache.get(key)?.(features[kind]) ?? null
  }
}
