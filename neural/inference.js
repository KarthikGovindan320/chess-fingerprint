// The export contains signed 8-bit matrices with one float scale per row.
// Batch norm is folded into each dense layer before quantization.
export function unit(x) {
  const norm = Math.sqrt(x.reduce((s, v) => s + v * v, 0)) || 1
  return x.map((v) => v / norm)
}
export function dot(row, x) {
  let v = 0
  for (let i = 0; i < x.length; i++) v += row[i] * x[i]
  return v
}
export function mean(vectors) {
  const out = new Float32Array(256)
  for (const v of vectors) for (let j = 0; j < 256; j++) out[j] += v[j] / vectors.length
  return out
}
function token(m) {
  if (m.startsWith('O-O')) return m.startsWith('O-O-O') ? 770 : 769
  const [, f, r] = [...m.matchAll(/([a-h])([1-8])/g)].at(-1)
  return (
    1 +
    ('NBRQK'.indexOf(m[0]) + 1) * 64 +
    (Number(r) - 1) * 8 +
    f.charCodeAt(0) -
    97 +
    384 * m.includes('x')
  )
}
export function input([side, text], skip) {
  const moves = text
    .split(' ')
    .slice(0, 96)
    .filter((m, i) => i % 2 === side)
    .map(token)
  return [side, ...Array.from({ length: 48 }, (_, i) => (i < skip ? 0 : moves[i] || 0))]
}
export function loadNetwork(buffer, middle = false) {
  let offset = 0
  function floats(n) {
    const a = new Float32Array(buffer, offset, n)
    offset += 4 * n
    return a
  }
  function matrix(rows, cols) {
    const scales = floats(rows)
    return Array.from(scales, (scale) => {
      const q = new Int8Array(buffer, offset, cols)
      offset += cols
      return Float32Array.from(q, (v) => v * scale)
    })
  }
  const width = middle ? 128 : 64,
    features = middle ? 1024 : 960
  const moves = matrix(1542, width)
  const layers = [
    [512, features],
    [384, 512],
    [256, 384],
  ].map(([r, c]) => [matrix(r, c), floats(r)])
  const head = matrix(4096, 256)
  const masters = (middle ? [1] : [0, 1]).map(() => [
    floats(256),
    Array.from({ length: 12 }, () => floats(256)),
  ])
  if (offset !== buffer.byteLength) throw Error('Invalid weight file')
  function embed(tokens) {
    let x = new Float32Array(features)
    for (let i = middle ? 10 : 0; i < 48; i++) {
      const id = tokens[i + 1]
      if (!id) continue
      const e = moves[id + tokens[0] * 771]
      if (middle) {
        if (i < 13) x.set(e, (i - 10) * width)
        const boundaries = [10, 13, 17, 24, 34, 48]
        const end = boundaries.findIndex((v) => v > i)
        const base = (end + 2) * width
        const scale = Math.sqrt(boundaries[end] - boundaries[end - 1])
        for (let j = 0; j < width; j++) x[base + j] += e[j] / scale
        continue
      }
      if (i < 12) x.set(e, i * 64)
      const start = 64 * (i < 10 ? 12 : i < 20 ? 13 : 14)
      for (let j = 0; j < 64; j++) x[start + j] += e[j] / 4
    }
    for (const [w, b] of layers) {
      const y = new Float32Array(b.length)
      for (let j = 0; j < b.length; j++) {
        const v = dot(w[j], x) + b[j]
        y[j] = b.length === 256 ? v : Math.max(0, v)
      }
      x = y
    }
    return unit(x)
  }
  function rank(games, skip, mode, profiles) {
    const center = (g) => mean(g.map((game) => embed(input(game, skip))))
    let x = center(games),
      rows = head
    if (mode !== 'online') {
      let [mu, proto] = masters[middle ? 0 : +!!skip]
      if (profiles) {
        const centers = profiles.map(center)
        mu = mean(centers)
        proto = centers.map((c) => unit(c.map((v, i) => v - mu[i])))
      }
      rows = proto
      x = x.map((v, i) => v - mu[i])
    }
    return rows
      .map((w, id) => ({ id, value: dot(w, x) * 32, signals: {} }))
      .sort((a, b) => b.value - a.value)
  }
  return { embed, rank, head }
}
