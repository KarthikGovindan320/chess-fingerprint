import fs from 'node:fs'
import assert from 'node:assert/strict'
import { collect, enroll, parseGame } from '../database.js'
import demo from '../evidence/blitz.json' with { type: 'json' }
import { loadNetwork } from '../neural/inference.js'
const net = (folder) =>
  loadNetwork(Uint8Array.from(fs.readFileSync(folder + '/weights.bin')).buffer, folder === 'middle')
const roster = collect(demo.refs, 10)
const predict = await enroll(roster, net('neural'), net('middle'), async () => {})
const report = { moves: {}, identification: {} }
function log(group, rank, loss) {
  group.n = (group.n || 0) + 1
  group.first = (group.first || 0) + Number(rank === 1)
  group.top3 = (group.top3 || 0) + Number(rank <= 3)
  if (loss !== undefined) group.loss = (group.loss || 0) + loss
}
const prefix = (line) => line.split(' ').slice(0, 32).join(' ')
const seen = new Set(demo.refs.map((r) => prefix(r.line)))
const csv = ['game,actual,policy,moves,movesPolicy,timing,timingPolicy']
for (const [i, { pgn, side, name }] of demo.tests.entries()) {
  const { line, evidence, players } = parseGame(pgn)
  assert.deepEqual(players, ['?', '?'])
  assert(!seen.has(prefix(line)))
  seen.add(prefix(line))
  const game = [side, line, evidence[side]],
    id = roster.names.indexOf(name)
  assert(id >= 0)
  const policy = predict.policy.score(game, ({ general, base, personal }, j, ply) => {
    for (const [key, v] of Object.entries({ general, base, personal: personal[id] })) {
      const rank =
        v
          .map((_, k) => k)
          .sort((a, b) => v[b] - v[a])
          .indexOf(j) + 1
      for (const phase of ['all', ply < 20 ? 'opening' : 'later']) {
        const group = (report.moves[phase] ??= {})
        log((group[key] ??= {}), rank, -Math.log(v[j]))
      }
    }
  })
  const scores = predict(game, 0, { engine: false }).sort((a, b) => a.id - b.id)
  const entry = [i + 1, name]
  for (const kind of ['policy', 'moves', 'movesPolicy', 'timing', 'timingPolicy']) {
    const values = scores.map(({ id, parts: p }) =>
      kind === 'policy'
        ? policy[id]
        : p[0] +
          p[1] +
          p[2] +
          (kind.startsWith('timing') ? p[3] : 0) +
          (kind.endsWith('Policy') ? 0.5 * policy[id] : 0),
    )
    const order = values.map((_, k) => k).sort((a, b) => values[b] - values[a])
    log((report.identification[kind] ??= {}), order.indexOf(id) + 1)
    entry.push(roster.names[order[0]])
  }
  csv.push(entry.join(','))
}
for (const phase of Object.values(report.moves)) for (const v of Object.values(phase)) v.loss /= v.n
console.log(report.identification, report.moves)
fs.writeFileSync('policy/results.json', JSON.stringify(report, null, 2) + '\n')
fs.writeFileSync('policy/games.csv', csv.join('\n') + '\n')
