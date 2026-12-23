import weights from './weights.json' with { type: 'json' }
const layers = weights.map(({ w, b }) => ({ w: Float32Array.from(w), b: Float32Array.from(b) }))
const square = (s) => s.charCodeAt(0) - 97 + 8 * (s[1] - 1)
function conv(x, index, skip) {
  const { w, b } = layers[index],
    out = b.length,
    input = index ? 32 : 16,
    r = index === 5 ? 0 : 1
  const y = new Float32Array(64 * out)
  for (let s = 0; s < 64; s++) {
    const start = s * out
    y.set(b, start)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if ((s & 7) + dx < 0 || (s & 7) + dx > 7 || s + 8 * dy < 0 || s + 8 * dy >= 64) continue
        let k = ((dy + r) * 3 + dx + r) * input * out
        const base = (s + 8 * dy + dx) * input
        for (let c = 0; c < input; c++, k += out) {
          const v = x[base + c]
          if (!v) continue
          for (let j = 0; j < out; j += 4) {
            y[start + j] += w[k + j] * v
            y[start + j + 1] += w[k + j + 1] * v
            y[start + j + 2] += w[k + j + 2] * v
            y[start + j + 3] += w[k + j + 3] * v
          }
        }
      }
  }
  if (index !== 5)
    for (let j = 0; j < y.length; j++) y[j] = Math.max(0, y[j] + (skip ? skip[j] : 0))
  return y
}
export function normalize(values) {
  const sum = values.reduce((a, b) => a + b, 0)
  return values.map((x) => x / sum)
}
export function neural(board, last, moves) {
  const turn = board.turn(),
    flip = turn === 'b' ? 56 : 0
  const input = new Float32Array(64 * 16)
  board
    .board()
    .flat()
    .forEach((p, i) => {
      input[(i ^ 56 ^ flip) * 16 + (p ? ' pnbrqk'.indexOf(p.type) + 6 * (turn !== p.color) : 0)] = 1
    })
  if (last) {
    input[(square(last.from) ^ flip) * 16 + 14] = 1
    input[(square(last.to) ^ flip) * 16 + 15] = 1
  }
  let x = conv(input, 0)
  for (const i of [1, 3]) x = conv(conv(x, i), i + 1, x)
  const h = conv(x, 5)
  const scores = moves.map((m) => {
    const a = (square(m.from) ^ flip) * 36,
      b = (square(m.to) ^ flip) * 36
    let v = h[a + 32] + h[b + 33]
    for (let i = 0; i < 16; i++) v += 0.25 * h[a + i] * h[b + 16 + i]
    return v - (m.promotion && m.promotion !== 'q' ? 5 : 0)
  })
  const max = Math.max(...scores)
  return normalize(scores.map((v) => Math.exp(v - max)))
}
