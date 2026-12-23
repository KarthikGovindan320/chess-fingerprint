import fs from 'node:fs'
import { compare, describe } from './features.js'
const groups = JSON.parse(fs.readFileSync('data/earlier.json')).map((g, i) => {
  const vectors = new Float32Array(Uint8Array.from(fs.readFileSync('data/vectors' + i)).buffer)
  const rows = g.slice(-1600)
  if (vectors.length !== rows.length * 512) throw Error('Missing embeddings')
  return rows.map((r, j) =>
    describe(
      r,
      vectors.subarray(j * 512, j * 512 + 256),
      vectors.subarray(j * 512 + 256, j * 512 + 512),
    ),
  )
})
for (const validation of [false, true]) {
  const cases = []
  const sets = groups.map((g) => (validation ? g.slice(-150) : g.slice(0, -150)))
  for (let step = 0; step < (validation ? 1 : 45); step++) {
    const starts = sets.map((g) => Math.floor(((g.length - 130) * step) / 45))
    const refs = sets.map((g, i) => g.slice(starts[i], starts[i] + 100))
    const queries = sets.map((g, i) =>
      g.slice(starts[i] + 100, starts[i] + (validation ? 150 : 130)),
    )
    const models = [0, 1].map((s) => compare(refs.map((g) => g.filter((r) => r.side === s))))
    queries.forEach((group, id) => group.forEach((r) => cases.push([id, models[r.side](r)])))
  }
  fs.writeFileSync('data/' + (validation ? 'valid' : 'fit') + '.json', JSON.stringify(cases))
}
