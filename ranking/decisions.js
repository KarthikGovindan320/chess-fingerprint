import fs from 'node:fs'
import { compare, describe } from './features.js'
import { positionModel } from './positions.js'
const groups = JSON.parse(fs.readFileSync('data/earlier.json')).map((g, i) => {
  const vectors = new Float32Array(Uint8Array.from(fs.readFileSync('data/vectors' + i)).buffer)
  const boards = JSON.parse(fs.readFileSync('data/board' + i + '.json'))
  return g
    .slice(-1600)
    .map((r, j) => ({
      ...describe(
        r,
        vectors.subarray(j * 512, j * 512 + 256),
        vectors.subarray(j * 512 + 256, j * 512 + 512),
      ),
      board: boards[j],
    }))
})
const variant = Number(process.argv[2])
const validation = variant === 0
const cases = []
const sets = groups.map((g) => (validation ? g : g.slice(0, -90)))
const width = validation ? 300 : variant
const rounds = validation ? 1 : 24
for (let step = 0; step < rounds; step++) {
  const starts = sets.map((g) =>
    validation
      ? g.length - 90 - width
      : Math.floor(((g.length - width - 40) * step) / (rounds - 1)),
  )
  const refs = sets.map((g, i) => g.slice(starts[i], starts[i] + width))
  const queries = sets.map((g, i) =>
    g.slice(starts[i] + width, starts[i] + width + (validation ? 90 : 40)),
  )
  const models = [0, 1].map((s) => {
    const rows = refs.map((g) => g.filter((r) => r.side === s))
    const a = compare(rows),
      b = positionModel(rows)
    return (r) => {
      const p = b(r)
      return a(r).map((v, i) => v.concat(p[i]))
    }
  })
  queries.forEach((group, id) =>
    group.forEach((r) => cases.push([id, ...models[r.side](r).flat()])),
  )
}
fs.writeFileSync(
  'data/decisions' + variant + '.bin',
  new Uint8Array(Float32Array.from(cases.flat()).buffer),
)
