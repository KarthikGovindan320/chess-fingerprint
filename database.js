import { personalize } from './policy/personal.js'
import { annotations, auxiliary } from './evidence/signals.js'
import { Chess } from 'chess.js'
import { input } from './neural/inference.js'
import { compare, describe } from './ranking/features.js'
import batchWeights from './ranking/weights.json' with { type: 'json' }
import { positions, positionModel } from './ranking/positions.js'
import choice from './ranking/choice.json' with { type: 'json' }

export function splitPGN(text) {
  // Header blocks are separated from the previous movetext by a newline.
  const games = []
  let part = [],
    hasMoves = false
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    if (/^\s*\[\w+\s+"/.test(line)) {
      if (hasMoves) {
        games.push(part.join('\n').trim())
        part = []
        hasMoves = false
      }
    } else if (line.trim() && !line.startsWith('%')) hasMoves = true
    part.push(line)
  }
  if (hasMoves) games.push(part.join('\n').trim())
  return games
}
export function parseGame(pgn) {
  const c = new Chess()
  c.loadPgn(pgn)
  const h = c.getHeaders(),
    moves = c.history()
  if (h.FEN || moves.length < 32)
    throw Error('Use a standard starting position and at least 16 full moves.')
  return {
    players: [h.White, h.Black].map((x) => x?.trim() || '?'),
    line: moves.join(' '),
    evidence: /\[%(clk|emt|choice) /.test(pgn)
      ? annotations(c.getComments(), h.TimeControl, moves.length)
      : null,
  }
}
export const key = (line) => line.split(' ').slice(0, 96).join(' ')
export function collect(records, minimum) {
  const players = new Map(),
    seen = new Set()
  for (const { players: names, line, evidence } of records) {
    seen.add(key(line))
    names.forEach((name, side) => {
      if (!name || /^(\?+|-|unknown|anonymous|nn)$/i.test(name)) return
      const id = name.toLowerCase()
      if (!players.has(id)) players.set(id, { name, lines: new Map() })
      players.get(id).lines.set(key(line), [side, line, evidence?.[side]])
    })
  }
  const groups = [...players.values()]
    .filter((p) => p.lines.size >= minimum)
    .sort((a, b) => b.lines.size - a.lines.size)
  return {
    seen,
    names: groups.map((p) => p.name),
    groups: groups.map((p) => [...p.lines.values()]),
  }
}
export async function enroll(data, full, mid, progress) {
  const supplement = auxiliary(data.groups)
  const rows = []
  let done = 0
  function encode(game) {
    const tokens = input(game, 0)
    return { ...describe(game, full.embed(tokens), mid.embed(tokens)), board: positions(game) }
  }
  for (const group of data.groups) {
    const records = []
    for (const g of group) {
      records.push(encode(g))
      if (++done % 40 === 0) await progress(done)
    }
    rows.push(records)
  }
  const models = [0, 1].map((side) => {
    const same = rows.map((group) => {
      const matching = group.filter((r) => r.side === side)
      return matching.length >= 2 ? matching : group
    })
    return { base: compare(same), pos: positionModel(same) }
  })
  const policy = personalize(data.groups, rows)
  const cache = new WeakMap()
  function predict(game, skip, options = {}) {
    const queries = Array.isArray(game[0]) ? game : [game]
    const scores = rows.map((_, id) => ({
      id,
      value: 0,
      parts: [0, 0, 0, 0, 0, 0],
      usage: [0, 0],
      signals: {},
    }))
    for (const g of queries) {
      if (!skip)
        for (const [k, kind] of ['timing', 'engine'].entries()) {
          const values = supplement(g[2], kind)
          if (!values) continue
          for (const s of scores) {
            s.usage[k]++
            if (options[kind] !== false) s.parts[k + 3] += values[s.id]
          }
        }
      if (options.policy && !skip) {
        if (!cache.has(g)) cache.set(g, policy.score(g))
        const values = cache.get(g)
        for (const s of scores) s.parts[5] += 0.5 * values[s.id]
      }
      const game = encode(g)
      const { base, pos } = models[g[0]]
      const features = base(game)
      const single = queries.length === 1 && !skip
      if (single) {
        const extra = pos(game)
        features.forEach((v, i) => v.push(...extra[i]))
      }
      const center =
        single &&
        choice.scale.map((_, j) => features.reduce((sum, v) => sum + v[j], 0) / features.length)
      for (const [id, v] of features.entries()) {
        const s = scores[id]
        if (skip) {
          s.parts[2] += 16 * v[24]
          continue
        }
        for (let i = 0; i < v.length; i++) {
          if (!single) {
            s.parts[i < 20 ? 0 : i < 24 ? 1 : 2] += batchWeights[i] * v[i]
            continue
          }
          const z = (v[i] - center[i]) / choice.scale[i]
          s.parts[i < 20 || i >= 28 ? 0 : i < 24 ? 1 : 2] +=
            choice.layers[0].w[0][i] * Math.max(-6, Math.min(6, z))
        }
      }
    }
    for (const s of scores) s.value = skip ? s.parts[2] : s.parts.reduce((a, b) => a + b)
    return scores.sort((a, b) => b.value - a.value)
  }
  return Object.assign(predict, { policy })
}
