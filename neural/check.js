import fs from 'node:fs'
import assert from 'node:assert/strict'
import { loadNetwork, input } from './inference.js'

import db from '../model.json' with { type: 'json' }
for (const folder of ['neural', 'middle']) {
  const read = (f) => JSON.parse(fs.readFileSync(folder + '/' + f + '.json'))
  const fixture = read('fixture'),
    report = read('results')
  const net = loadNetwork(
    Uint8Array.from(fs.readFileSync(folder + '/weights.bin')).buffer,
    folder === 'middle',
  )
  const [tokens, vector, expected] = fixture
  const embedding = net.embed(tokens)
  const diff = Math.max(...embedding.map((x, i) => Math.abs(x - vector[i])))
  console.log('Max embedding error', diff)
  assert(diff < 1e-5)
  const order = net.head
    .map((row, id) => [id, row.reduce((s, x, i) => s + x * embedding[i], 0)])
    .sort((a, b) => b[1] - a[1])
  assert.deepEqual(
    order.slice(0, 5).map(([id]) => id),
    expected,
  )
  for (const skip of folder === 'middle' ? [10] : [0, 10])
    for (const [n, total, hits] of report['masters' + +!!skip]) {
      let correct = 0
      db.test.forEach((group, id) => {
        for (let i = 0; i < 40; i += n)
          correct += net.rank(group.slice(i, i + n), skip, 'masters')[0].id === id
      })
      assert.equal(correct, hits)
    }
  console.log('Neural classifier and masters benchmarks passed')
}
