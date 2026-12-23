import { loadNetwork } from '../neural/inference.js'
import { enroll } from '../database.js'
import fs from 'node:fs'
const net = (folder) =>
  loadNetwork(Uint8Array.from(fs.readFileSync(folder + '/weights.bin')).buffer, folder === 'middle')
const full = net('neural'),
  mid = net('middle')
const chrono = JSON.parse(fs.readFileSync('data/chrono.json'))
const earlier = JSON.parse(fs.readFileSync('data/earlier.json'))
const groups = chrono.map(([ref], id) => [
  ...earlier[id].slice(-Number(process.env.EXTRA || 0)).slice(0, Number(process.env.EXTRA || 0)),
  ...ref.map(([, s, t]) => [s, t]),
])
const predict = await enroll({ groups }, full, mid, async () => {})
for (const n of [1, 2, 5, 10, 20]) {
  const counts = { n, games: 0, first: 0, top3: 0, late: 0 }
  for (const [id, [, test]] of chrono.entries()) {
    for (let i = 0; i < test.length; i += n) {
      const q = test.slice(i, i + n).map(([, s, t]) => [s, t])
      const r = predict(q, false)
      counts.games++
      counts.first += r[0].id === id
      counts.top3 += r.slice(0, 3).some((s) => s.id === id)
      counts.late += predict(q, true)[0].id === id
    }
  }
  console.log(counts)
}
