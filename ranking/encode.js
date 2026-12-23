import { loadNetwork, input } from '../neural/inference.js'
import fs from 'node:fs'
const net = (f) =>
  loadNetwork(Uint8Array.from(fs.readFileSync(f + '/weights.bin')).buffer, f === 'middle')
const full = net('neural'),
  mid = net('middle')
const groups = JSON.parse(fs.readFileSync('data/earlier.json'))
const i = Number(process.argv[2])
const out = fs.openSync('data/vectors' + i, 'w')
for (const g of groups[i].slice(-1600)) {
  const tokens = input(g, 0)
  fs.writeSync(out, full.embed(tokens))
  fs.writeSync(out, mid.embed(tokens))
}
