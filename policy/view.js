const el = (id) => document.getElementById(id)
const percent = (v) => (v < 0.0005 ? '<0.1%' : (v * 100).toFixed(1) + '%')
export function showForecast(library, board, history, ply, side, seek) {
  const panel = el('forecast')
  panel.hidden = !library
  if (!library) return
  const profile = el('candidate')
  if (profile.library !== library) {
    profile.library = library
    profile.replaceChildren(...library.names.map((name, i) => new Option(name, i)))
  }
  const list = el('forecasts'),
    reveal = el('actualMove'),
    next = el('nextTurn')
  list.replaceChildren()
  reveal.hidden = true
  el('played').textContent = ''
  const target = ply % 2 === side
  const n = ply + (target ? 2 : 1)
  next.disabled = n >= history.length
  next.onclick = () => seek(n)
  if (!target || ply >= history.length) {
    el('played').textContent = next.disabled
      ? 'No more target moves.'
      : 'Opponent to move. Advance to the next target turn.'
    return
  }
  const {
    moves,
    base,
    personal: [p],
  } = library.predict.policy.forecast(board, history[ply - 1], ply, [+profile.value])
  const order = p.map((_, j) => j).sort((a, b) => p[b] - p[a])
  function row(...values) {
    for (const v of values) {
      const cell = document.createElement('span')
      cell.textContent = v
      list.append(cell)
    }
  }
  row('Move', 'All players', 'Selected player')
  for (const j of order.slice(0, 3)) row(moves[j].san, percent(base[j]), percent(p[j]))
  reveal.hidden = false
  reveal.onclick = () => {
    const j = moves.findIndex((m) => m.san === history[ply].san)
    reveal.hidden = true
    el('played').textContent =
      'Played ' +
      moves[j].san +
      ' · #' +
      (order.indexOf(j) + 1) +
      ' of ' +
      moves.length +
      ' · ' +
      percent(p[j])
  }
}
