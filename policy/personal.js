import { Chess } from 'chess.js'
import { neural, normalize } from './network.js'
const action = (m) => m.from + m.to + (m.promotion || '')
function add(map, key, a) {
  let row = map.get(key)
  if (!row) map.set(key, (row = { n: 0, m: new Map() }))
  row.n++
  row.m.set(a, 1 + (row.m.get(a) || 0))
}
function contexts(fen) {
  const [layout, side] = fen.split(' ')
  const own = layout
    .replace(/[1-8]/g, (n) => '.'.repeat(+n))
    .replaceAll('/', '')
    .replace(side === 'w' ? /[^A-Z]/g : /[^a-z]/g, '.')
  return [fen, own]
}
function style(san) {
  const piece = /^[NBRQK]/.test(san) ? san[0] : san.startsWith('O') ? 'O' : 'P'
  return [
    piece + san.replace(/[+#]|=[NBRQ]/g, '').slice(-2),
    piece + (san.includes('x') ? 'x' : '-'),
    /[+#]/.test(san) ? '+' : '-',
  ]
}
function table(groups, rows) {
  const t = new Map()
  for (const row of rows)
    for (const [fen, own, , a] of row.board) {
      add(t, fen, a)
      add(t, own, a)
    }
  for (const [side, line] of groups) {
    const moves = line.split(' ')
    for (let i = side; i < moves.length; i += 2) {
      const phase = side + '/' + (i < 20 ? 0 : i < 60 ? 1 : 2) + '/'
      style(moves[i]).forEach((a, j) => add(t, phase + j, a))
    }
  }
  return t
}
function mix(prior, row, actions, strength) {
  if (!row) return prior
  return normalize(actions.map((a, j) => strength * prior[j] + (row.m.get(a) || 0)))
}
export function personalize(groups, rows) {
  const pool = table(groups.flat(), rows.flat())
  const players = groups.map((g, i) => table(g, rows[i]))
  function forecast(board, last, ply, ids = players.map((_, i) => i)) {
    const moves = board.moves({ verbose: true })
    const keys = moves.map(action)
    const [exact, setup] = contexts(board.fen().split(' ').slice(0, 4).join(' '))
    const general = neural(board, last, moves)
    const base = mix(general, pool.get(exact), keys, 6)
    const phase = (ply % 2) + '/' + (ply < 20 ? 0 : ply < 60 ? 1 : 2) + '/'
    const styles = moves.map((m) => style(m.san))
    const personal = ids.map((id) => {
      const t = players[id]
      const factors = [0.32, 0.22, 0.16].map((weight, j) => {
        const p = pool.get(phase + j),
          r = t.get(phase + j)
        if (!r || !p) return () => 0
        return (a) => {
          const prior = ((p.m.get(a) || 0) + 1) / (p.n + 1)
          return weight * Math.log(((r.m.get(a) || 0) / prior + 80) / (r.n + 80))
        }
      })
      const adjusted = normalize(
        base.map((v, i) => v * Math.exp(styles[i].reduce((sum, a, j) => sum + factors[j](a), 0))),
      )
      return mix(mix(adjusted, t.get(setup), keys, 8), t.get(exact), keys, 2)
    })
    return { moves, base, general, personal }
  }
  function score([side, line], observe) {
    const board = new Chess(),
      values = players.map(() => 0)
    let last
    for (const [i, san] of line.split(' ').slice(0, 96).entries()) {
      if (i % 2 === side) {
        const f = forecast(board, last, i)
        const j = f.moves.findIndex((m) => m.san === san)
        if (j < 0) throw Error('Move not in legal list: ' + san)
        if (f.moves.length > 1) {
          observe?.(f, j, i)
          f.personal.forEach((p, id) => (values[id] += Math.log(p[j] / f.base[j])))
        }
      }
      last = board.move(san)
    }
    return values
  }
  return { forecast, score }
}
