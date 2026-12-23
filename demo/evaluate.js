import { loadNetwork } from '../neural/inference.js'
import { collect, enroll, splitPGN } from '../database.js'
import fs from 'node:fs'
import db from '../model.json' with { type: 'json' }
const net = (folder) =>
  loadNetwork(Uint8Array.from(fs.readFileSync(folder + '/weights.bin')).buffer, folder === 'middle')
const full = net('neural'),
  mid = net('middle')
const records = splitPGN(fs.readFileSync('demo/reference.pgn', 'utf8')).map((p) => ({
  players: [...p.matchAll(/\[(?:White|Black) "(.*)"\]/g)].map((m) => m[1]),
  line: p.split('\n\n')[1].replace(/\d+\. | \*$/g, ''),
}))
const data = collect(records, 10)
const predict = await enroll(data, full, mid, async () => {})
let first = 0,
  top3 = 0,
  late = 0
const last = [
  'Anand',
  'Botvinnik',
  'Capablanca',
  'Carlsen',
  'Fischer',
  'Karpov',
  'Kasparov',
  'Kramnik',
  'Morphy',
  'Nakamura',
  'Polgár',
  'Tal',
]
db.test.forEach((group, i) => {
  const id = data.names.findIndex((n) => n.endsWith(last[i]))
  const correct = []
  for (const [j, g] of group.entries()) {
    const r = predict(g, false)
    const pos = r.findIndex((x) => x.id === id)
    first += pos === 0
    top3 += pos < 3
    const hit = predict(g, true)[0].id === id
    late += hit
    if (!pos) correct.push([j, g[0], +hit])
  }
  console.log(last[i], JSON.stringify(correct))
})
console.log({ first, top3, late })
