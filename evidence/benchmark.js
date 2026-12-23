import fs from 'node:fs'
import assert from 'node:assert/strict'
import { loadNetwork } from '../neural/inference.js'
import { parseGame, splitPGN, collect, key, enroll } from '../database.js'
const dataset = process.argv[2]
assert(['timed', 'master'].includes(dataset))
const timed = dataset === 'timed'
const run = process.argv[3] || dataset
assert(/^[a-z0-9-]+$/.test(run))
const n = timed ? 700 : 3500
const read = (f) => fs.readFileSync('data/' + f, 'utf8')
const pgn = splitPGN(read(run + '-engine.pgn'))
const truth = timed
  ? JSON.parse(read('timed-key.json'))
  : read('singles/answers.txt')
      .trim()
      .split('\n')
      .map((row) => {
        const [file, name] = row.split('   ')
        return [name, +file.includes('black')]
      })
assert.equal(pgn.length, n + truth.length)
const records = pgn.map(parseGame)
const roster = collect(records.slice(0, n), 10)
assert.equal(roster.names.length, 7)
assert(roster.groups.every((g) => g.length === n / 7))
const net = (folder) =>
  loadNetwork(Uint8Array.from(fs.readFileSync(folder + '/weights.bin')).buffer, folder === 'middle')
const predict = await enroll(roster, net('neural'), net('middle'), async () => {})
const trials = timed ? ['moves', 'timing', 'engine', 'both'] : ['moves', 'engine']
const results = [
  [
    'file',
    'side',
    'actual',
    ...trials.flatMap((t) => [t, t + 'Rank']),
    'timedMoves',
    'engineDecisions',
  ],
]
const stats = Object.fromEntries(trials.map((t) => [t, { first: 0, top3: 0, gained: 0, lost: 0 }]))
for (const [i, [name, s]] of truth.entries()) {
  const { line, evidence, players } = records[n + i]
  assert.deepEqual(players, ['?', '?'])
  assert(!roster.seen.has(key(line)))
  const scores = predict([[s, line, evidence[s]]], false)
  assert.equal(scores[0].usage[0], +timed)
  if (!scores[0].usage[1]) console.log('engine fallback', i, evidence[s].analyzed)
  const row = [i + 1, 'WB'[s], name]
  let base
  for (const t of trials) {
    const score = ({ parts: p }) =>
      p[0] +
      p[1] +
      p[2] +
      (['both', 'timing'].includes(t) ? p[3] : 0) +
      (['both', 'engine'].includes(t) ? p[4] : 0)
    const order = scores
      .slice()
      .sort((a, b) => score(b) - score(a))
      .map((s) => roster.names[s.id])
    const pos = order.indexOf(name) + 1
    assert(pos > 0)
    if (t === 'moves') base = pos
    stats[t].first += pos === 1
    stats[t].top3 += pos <= 3
    stats[t].gained += pos === 1 && base !== 1
    stats[t].lost += pos !== 1 && base === 1
    row.push(order[0], pos)
  }
  results.push([...row, evidence[s].timed, evidence[s].analyzed])
}
console.log(dataset, stats)
fs.writeFileSync('evidence/' + run + '.csv', results.map((r) => r.join(',')).join('\n') + '\n')
fs.writeFileSync('evidence/' + run + '.json', JSON.stringify(stats, null, 2))
