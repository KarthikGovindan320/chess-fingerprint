import { showForecast } from './policy/view.js'
import { identification } from './identify.js'
import lateReport from './middle/results.json'
const middleNet = loadNetwork(Uint8Array.from(atob(MIDNET), (c) => c.charCodeAt(0)).buffer, true)
let reference, truth
import { loadNetwork } from './neural/inference.js'
import samples from './neural/samples.json'
import report from './neural/results.json'
const network = loadNetwork(Uint8Array.from(atob(NETWORK), (c) => c.charCodeAt(0)).buffer)
const onlineIds = Object.keys(samples).map(Number)
let mode = 'online'
import { Chess } from 'chess.js'
import { fit, rank } from './model.js'
import db from './model.json'
const masters = [
  'Viswanathan Anand',
  'Mikhail Botvinnik',
  'José Capablanca',
  'Magnus Carlsen',
  'Bobby Fischer',
  'Anatoly Karpov',
  'Garry Kasparov',
  'Vladimir Kramnik',
  'Paul Morphy',
  'Hikaru Nakamura',
  'Judit Polgár',
  'Mikhail Tal',
]
const $ = (id) => document.getElementById(id)
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const profiles = new Map()
let player = onlineIds[0],
  batch = samples[player],
  size = 10,
  games,
  expanded = false,
  revealed = false,
  custom = false
let game, ply, history, timer, board
function stop() {
  clearInterval(timer)
  timer = null
  $('play').textContent = '▶'
}
function showPosition(n) {
  n = Math.max(0, Math.min(history.length, n))
  while (ply < n) board.move(history[ply++])
  while (ply > n) {
    board.undo()
    ply--
  }
  showForecast(mode === 'database' ? reference : null, board, history, ply, games[game][0], (n) => {
    stop()
    showPosition(n)
  })
  const last = history[ply - 1]
  $('seek').value = ply
  $('move').textContent = last
    ? Math.ceil(ply / 2) + (ply % 2 ? '. ' : '... ') + last.san + ' · ' + ply + '/' + history.length
    : 'Start'
  $('board').innerHTML = board
    .board()
    .flat()
    .map((piece, i) => {
      const x = i % 8,
        y = i >> 3,
        file = 'abcdefgh'[x],
        square = file + (8 - y)
      return (
        '<div class="square ' +
        ((x + y) % 2 ? 'dark ' : '') +
        ([last?.from, last?.to].includes(square) ? 'lit' : '') +
        '">' +
        (piece
          ? '<svg viewBox="0 0 45 45">' + PIECES[piece.color + piece.type.toUpperCase()] + '</svg>'
          : '') +
        (x ? '' : '<span class="rank">' + (8 - y) + '</span>') +
        (y === 7 ? '<span class="file">' + file + '</span>' : '') +
        '</div>'
      )
    })
    .join('')
}
function selectGame(index, position = 20) {
  stop()
  game = index
  $('game').value = index
  const [side, text] = games[index]
  $('side').textContent = 'Target · ' + (side ? '● Black' : '○ White')
  board = new Chess()
  history = text.split(' ').map((m) => board.move(m))
  board.reset()
  ply = 0
  $('seek').max = history.length
  showPosition(position + (mode === 'database' ? side : 0))
}
$('candidate').onchange = () => {
  stop()
  showPosition(ply)
}
$('game').onchange = (e) => selectGame(+e.target.value)
$('seek').oninput = (e) => {
  stop()
  showPosition(+e.target.value)
}
for (const [id, delta] of Object.entries({ start: -9999, prev: -1, next: 1, end: 9999 }))
  $(id).onclick = () => {
    stop()
    showPosition(ply + delta)
  }
$('play').onclick = () => {
  if (timer) return stop()
  if (ply === history.length) showPosition(0)
  $('play').textContent = 'Ⅱ'
  timer = setInterval(() => {
    showPosition(ply + 1)
    if (ply === history.length) stop()
  }, 620)
}
document.onkeydown = (e) => {
  if ($('modal').open || ['SELECT', 'INPUT'].includes(e.target.tagName)) return
  if (e.key === 'ArrowLeft') $('prev').click()
  if (e.key === 'ArrowRight') $('next').click()
}
// Nested ridges with offsets derived from the selected player's move sample.
function fingerprint(text) {
  let seed = 0
  for (const c of text) seed = (seed * 31 + c.charCodeAt(0)) >>> 0
  const phase = (seed % 100) / 16
  let svg = ''
  for (let j = 1; j < 24; j++) {
    let d = ''
    for (let k = 0; k <= 180; k++) {
      const t = (k * Math.PI) / 90,
        r = j * 4.6 * (1 + 0.05 * Math.sin(3 * t + phase) + 0.035 * Math.cos(5 * t))
      const x =
        100 + r * Math.cos(t) + (13 * Math.sin(2 * t) * j) / 24 + 10 * Math.cos(phase + j / 9)
      const y = 115 + 1.26 * r * Math.sin(t) + 12 * Math.sin(phase + j / 6)
      d += (k === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1)
    }
    svg +=
      '<path d="' +
      d +
      '" fill="none" stroke="#81eac1" stroke-width="2.25" stroke-linecap="round" stroke-dasharray="' +
      (42 + j * 4) +
      ' ' +
      ((j % 4) + 4) +
      '" stroke-dashoffset="' +
      ((seed % 83) + j * 17) +
      '"/>'
  }
  $('print').innerHTML = svg
}
function render() {
  games = batch.slice(0, size)
  const database = mode === 'database'
  $('shuffle').textContent = database ? 'Identify another game' : '⤨  New mystery'
  document.querySelector('h1').textContent =
    database && size === 1 ? 'Who played this game?' : 'Who played these games?'
  const neural = mode !== 'classic'
  const online = mode === 'online' && !custom
  const names = database
    ? reference.names
    : custom
      ? [...profiles.keys()]
      : online
        ? ACCOUNTS
        : masters
  const weights = neural ? null : custom ? fit([...profiles.values()]) : db.weights
  const skip = $('late').checked ? 10 : 0
  const scores = database
    ? reference.predict(games, skip, {
        timing: $('timing').checked,
        engine: $('engine').checked,
        policy: $('policy').checked,
      })
    : neural
      ? (skip ? middleNet : network).rank(games, skip, mode, custom ? [...profiles.values()] : null)
      : rank(weights, names.length, games, skip)
  const best = scores[0]
  $('extras').hidden = !database
  $('policy').disabled = !!skip
  if (database) {
    const totals = games.reduce(
      (a, g) => [a[0] + (g[2]?.timed || 0), a[1] + (g[2]?.analyzed || 0)],
      [0, 0],
    )
    const coverage = ['timing', 'engine'].map((key, i) => {
      const active = best.usage[i]
      $(key).disabled = !active
      $(key).parentElement.classList.toggle('missing', !active)
      if (!active) return i ? 'No matched analysis' : 'No matched clocks'
      return totals[i] + (i ? ' decisions' : ' timed moves') + ($(key).checked ? '' : ' (off)')
    })
    if (size === 1 && !skip) {
      const f = games[0][2]
      if (best.usage[0] && $('timing').checked)
        coverage[0] += ' · median ' + Math.expm1(f.timing[3]).toFixed(1) + 's'
      if (best.usage[1] && $('engine').checked)
        coverage[1] += ' · ' + Math.round(f.engine[0] * 100) + '% top line'
    }
    $('coverage').textContent = skip
      ? 'Middlegame only · extra signals disabled'
      : coverage.join(' · ')
  }
  const mass = scores.map((s) => Math.exp((s.value - best.value) / (neural ? 1 : 2)))
  const total = mass.reduce((a, b) => a + b)
  const pct = mass.map((m) => (100 * m) / total)
  $('model').options[1].textContent =
    custom && neural ? 'Neural · My players' : 'Neural · 12 masters'
  $('model').options[2].textContent =
    custom && !neural ? 'Classic · My players' : 'Classic · 12 masters'
  $('source').textContent = database
    ? 'Blind prediction'
    : custom
      ? 'My players'
      : player === null
        ? 'Imported games'
        : online
          ? 'Lichess · 2015'
          : 'Mystery player'
  $('sizes').innerHTML =
    player === null
      ? ''
      : (online ? [1, 5, 10, 30] : [1, 5, 10])
          .map(
            (n) =>
              '<button class="' +
              (n === size ? 'active' : '') +
              '" data-size="' +
              n +
              '">' +
              n +
              (online ? '' : n === 1 ? ' game' : ' games') +
              '</button>',
          )
          .join('')
  $('game').innerHTML = games
    .map((_, i) => '<option value="' + i + '">Game ' + (i + 1) + ' of ' + size + '</option>')
    .join('')
  selectGame(0, skip ? 22 : 20)
  $('matchLabel').textContent = database && size === 1 ? 'FIRST CHOICE · SINGLE GAME' : 'TOP MATCH'
  $('winner').innerHTML = (
    best.value === scores[1].value ? 'No clear match' : escape(names[best.id])
  ).replace(/ (\S+)$/, '<br>$1')
  $('summary').textContent =
    games.length +
    ' game' +
    (size === 1 ? '' : 's') +
    ' · ' +
    games.reduce(
      (a, [side, s]) =>
        a +
        Math.max(
          0,
          Math.min(neural ? 48 : Infinity, Math.ceil((s.split(' ').length - side) / 2)) - skip,
        ),
      0,
    ) +
    ' target moves'
  fingerprint(games.map((g) => g[1]).join())
  function results() {
    $('expand').textContent = expanded
      ? 'Show fewer'
      : online
        ? 'Top 50'
        : 'View all ' + names.length
    $('expand').hidden = names.length <= 5
    $('ranking').innerHTML = scores
      .slice(0, expanded ? (online ? 50 : names.length) : 5)
      .map(
        ({ id }, i) =>
          '<div class="result"><span class="num">' +
          String(i + 1).padStart(2, '0') +
          '</span><strong>' +
          escape(names[id]) +
          '</strong><div class="track"><div style="width:' +
          (neural ? (100 * pct[i]) / pct[0] : pct[i]) +
          '%"></div></div><span class="score">' +
          pct[i].toFixed(1) +
          '%</span></div>',
      )
      .join('')
  }
  $('expand').onclick = () => {
    expanded = !expanded
    results()
  }
  results()
  function answer() {
    if (database) {
      const panel = $('answer')
      if (!truth) panel.innerHTML = '<p>Anonymous game · no name supplied</p>'
      else if (revealed) {
        const pos = scores.findIndex((s) => names[s.id].toLowerCase() === truth.toLowerCase())
        panel.innerHTML =
          '<p>' +
          escape(truth) +
          ' · ' +
          (pos < 0
            ? 'Outside this roster'
            : (pos === 0 ? 'Correct · ' : '') + 'rank ' + (pos + 1)) +
          '</p>'
      } else {
        panel.innerHTML = '<button id="reveal">Reveal supplied name →</button>'
        $('reveal').onclick = () => {
          revealed = true
          answer()
        }
      }
      return
    }
    if (player === null)
      $('answer').innerHTML = '<p>Closest in this roster · relative scores only</p>'
    else if (revealed)
      $('answer').innerHTML =
        '<p>' +
        (player === best.id && best.value !== scores[1].value ? 'Correct! ' : 'Actual player · ') +
        escape(names[player]) +
        ' &nbsp; (#' +
        (1 + scores.findIndex((s) => s.id === player)) +
        ')</p>'
    else {
      $('answer').innerHTML = '<button id="reveal">Reveal actual player &nbsp; →</button>'
      $('reveal').onclick = () => {
        revealed = true
        answer()
      }
    }
  }
  answer()
  if (database) {
    $('clueTitle').textContent = skip ? 'Middlegame only' : 'How the players compare'
    $('why').textContent =
      'Checked against ' +
      reference.seen.size.toLocaleString('en-US') +
      ' distinct reference games. No match to the stored move sequences. ' +
      (skip ? 'Only turns 11–48 count. ' : 'Each card shows the leader for that signal. ') +
      'Ranking weights are relative, not a probability of identity. A player outside the database still gets a closest match.'
    $('signals').replaceChildren()
    const cards = [0, 1, 2]
    if (best.usage[0] && $('timing').checked) cards.push(3)
    if (best.usage[1] && $('engine').checked) cards.push(4)
    if ($('policy').checked) cards.push(5)
    for (const i of skip ? [2] : cards) {
      const lead = scores.reduce((a, b) => (a.parts[i] >= b.parts[i] ? a : b))
      const label = [
        size === 1 && !skip ? 'Positions & repertoire' : 'Repertoire',
        'Full-game network',
        'Middlegame network',
        'Move timing',
        'Stockfish choices',
        'Move prediction',
      ][i]
      const div = document.createElement('div')
      div.className = 'clue'
      div.innerHTML =
        label +
        '<br><b>' +
        escape(names[lead.id]) +
        '</b><br>' +
        reference.counts[lead.id] +
        ' reference games'
      $('signals').append(div)
    }
    return
  }
  if (neural) {
    $('clueTitle').textContent = 'Neural fingerprint'
    $('why').textContent =
      'The network embeds up to 48 moves by the target side per game. ' +
      (skip ? 'Moves 1–10 are masked. ' : '') +
      'Bars compare each score with the leader. Percentages are relative weights across the roster, not confidence. Even an unknown player gets a match.'
    $('signals').replaceChildren()
    for (const [key, value] of [
      ['Candidates', names.length.toLocaleString('en-US')],
      ['Training games', '2,082,884'],
      ['Embedding', '256 dimensions'],
    ]) {
      const div = document.createElement('div')
      div.className = 'clue'
      div.innerHTML = key + '<br><b>' + value + '</b>'
      $('signals').append(div)
    }
    return
  }
  $('clueTitle').textContent = skip ? 'After the opening' : 'Opening clues'
  const clues = Object.entries(best.signals)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
  $('why').textContent =
    (skip
      ? 'Only moves from turn 11 onward count. The board still shows the full game. '
      : clues.length
        ? 'These moves favored ' + names[best.id] + '. Select a line to replay it. '
        : 'No positive opening clues for this match. ') +
    'Ranking percentages show relative weight, not the probability of a correct identification.'
  $('signals').replaceChildren()
  for (const [line] of clues) {
    const moves = line.split(' '),
      n = moves.length
    const idx = games.findIndex(
      ([s, t]) =>
        s === (n - 1) % 2 && (' ' + t.replace(/[+#]/g, '') + ' ').startsWith(' ' + line + ' '),
    )
    const button = document.createElement('button')
    button.className = 'clue'
    button.innerHTML =
      'Game ' +
      (idx + 1) +
      ' · <b>' +
      Math.ceil(n / 2) +
      (n % 2 ? '. ' : '... ') +
      moves.pop() +
      '</b><br>' +
      (moves.join(' ') || 'First move')
    button.onclick = () => {
      selectGame(idx, n)
      $('board').scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    $('signals').append(button)
  }
}
$('policy').onchange = $('timing').onchange = $('engine').onchange = $('late').onchange = render
$('sizes').onclick = (e) => {
  if (e.target.dataset.size) {
    size = +e.target.dataset.size
    render()
  }
}
$('shuffle').onclick = () => {
  if (mode === 'database') return identify()
  const old = player
  if (mode === 'online') {
    do player = onlineIds[Math.floor(Math.random() * onlineIds.length)]
    while (player === old)
    batch = samples[player]
    if (![1, 5, 10, 30].includes(size)) size = 10
    revealed = custom = expanded = false
    render()
    return
  }
  do player = Math.floor(Math.random() * masters.length)
  while (player === old)
  const offset = 10 * Math.floor(Math.random() * 4)
  batch = db.test[player].slice(offset, offset + 10)
  if (![1, 5, 10].includes(size)) size = 5
  revealed = custom = expanded = false
  render()
}
$('model').onchange = () => {
  if ($('model').value === 'database') {
    $('model').value = mode
    return identify()
  }
  const wasOnline = mode === 'online'
  mode = $('model').value
  if (custom) {
    custom = false
    player = null
  }
  if (!custom && wasOnline !== (mode === 'online') && player !== null) {
    if (mode === 'online') return $('shuffle').click()
    player = 4
    batch = db.test[player].slice(0, 10)
    size = 5
    revealed = false
  }
  expanded = false
  render()
}
function modal(title, html) {
  stop()
  $('title').textContent = title
  $('body').innerHTML = html
  $('modal').showModal()
}
const examples = db.test.flatMap((group, i) =>
  group.map(([side, moves]) => ({ side, moves, name: masters[i] })),
)
const identify = identification(network, middleNet, modal, examples, (library, record, label) => {
  reference = library
  truth = label
  mode = 'database'
  $('model').value = mode
  batch = record
  size = batch.length
  player = null
  custom = expanded = revealed = false
  $('timing').checked = true
  $('engine').checked = false
  $('policy').checked = false
  $('late').checked = false
  render()
})
$('identify').onclick = identify
$('close').onclick = () => $('modal').close()
$('results').onclick = $('metrics').onclick = () =>
  modal(
    'Recognition benchmarks',
    `
<h2>Timed blitz · 7 players</h2>
<p>Each account contributed 100 January 2024 reference games and 50 unseen February games from the <a href="https://www.chess.com/news/view/published-data-api" target="_blank" rel="noopener">Chess.com public archives</a>. Every game was three minutes with no increment. All tests rank the same 350 games individually.</p>
<table><tr><th>Signals</th><th>First</th><th>Top 3</th></tr>
<tr><td>Moves alone</td><td>197 · 56.3%</td><td>290</td></tr>
<tr><td>+ timing</td><td>231 · 66.0%</td><td>309</td></tr>
<tr><td>+ Stockfish</td><td>194 · 55.4%</td><td>285</td></tr>
<tr><td>+ both</td><td>226 · 64.6%</td><td>307</td></tr>
<tr><td>Move prediction alone</td><td>175 · 50.0%</td><td>277</td></tr>
<tr><td>Moves + prediction</td><td>193 · 55.1%</td><td>289</td></tr>
<tr><td>Moves + timing + prediction</td><td>222 · 63.4%</td><td>308</td></tr></table>
<p>When given the correct profile, personalized forecasts got 5,610 of 13,953 decisions right (40.2%). Pooling all players got 5,583 right (40.0%). Personalization helped on turns 1–10 and hurt on turns 11–48. The optional prediction signal stays off by default.</p>
<p>Timing is on by default when enough records match. Stockfish is optional. Its fast search sampled up to ten decisions per player, so close calls can be noisy. Results apply to this group and time control.</p>
<h2>One unseen game · 7 masters</h2>
<p>We ranked all seven candidates for every game. Each player contributed 20 later games. No predictions were excluded.</p>
<table><tr><th>References each</th><th>First</th><th>Top 3</th></tr><tr><td>100</td><td>61/140</td><td>102/140</td></tr><tr><td>500</td><td>74/140</td><td>115/140</td></tr></table>
<p>Adding Stockfish to the 500-reference test gave 73/140 first and 117/140 top three. These games had no clock data. These are development results on the same players used for training. A ranking weight is not the chance of a correct identification. The separate 12-master demo draws at random from 480 held-out games, with 158 correct first choices.</p>
<h2>Lichess accounts</h2>
<p>Skip 10 uses a separate network trained exclusively on moves 11–48. Trained on January and February 2015 rated games from <a href="https://database.lichess.org/" target="_blank" rel="noopener">Lichess</a>. For each qualifying account, we took the first 30 eligible games in March. Each prediction ranks all 4,096 accounts.</p>
<table><tr><th>Games</th><th>First</th><th>Top 10</th><th>Skip 10 · first</th></tr>${report.online0.map(([n, t, h, k], i) => '<tr><td>' + n + '</td>' + [h, k, lateReport.online1[i][2]].map((v) => '<td>' + ((100 * v) / t).toFixed(1) + '%</td>').join('') + '</tr>').join('')}</table>
<p>${report.online0[0][1]} accounts tested per row. The replay demo samples 32 accounts with at least 100 qualifying March games. A username is an account label, not proof of identity.</p>
<h2>Transfer to 12 masters</h2><p>We average neural embeddings from each master’s reference games and compare against the same hidden games as the classic model.</p>
<table><tr><th>Games</th><th>Neural</th><th>Classic</th></tr>${report.masters0.map(([n, t, h], i) => '<tr><td>' + n + '</td><td>' + h + '/' + t + '</td><td>' + db.stats[i].hits + '/' + t + '</td></tr>').join('')}</table>`,
  )
$('about').onclick = () =>
  modal(
    'How Chessprint works',
    `
<p><b>Predict next move</b> compares a player you select with the whole reference pool. The network sees the board, last move and legal options. Each profile adjusts the forecast using earlier replies, piece placement and habits. Reveal the recorded move or advance to the next target turn. Select Move prediction to include these forecasts in identification for up to 48 turns per side.</p>
<p><b>Timed blitz demo</b> uses three-minute games. Move timing compares pace, pauses and quick replies. Stockfish compares how often a player chooses its first or second line, including positions where the two evaluations are close. Turn each signal off to compare the same game.</p>
<p>Imported games need [%clk] with a simple time control, or [%emt] for elapsed time. Stockfish scores require [%choice] annotations from the helper. Each player needs eight eligible reference games per signal. A missing signal leaves the other scores unchanged.</p>
<p>Choose <b>Identify a game</b> to build a temporary database from labeled PGNs. Compare one or several separate games using a learned ranking of opening choices, move patterns and both neural models. The optional name reveal reads the supplied header only after prediction. Close the tab to clear private games.</p><p>Choose a roster, vary the number of games, then reveal the answer. The replay position does not affect scoring. Switch between the two master models to compare their predictions.</p><p>The neural model uses only color and the target’s first 48 moves, encoded by piece, destination and capture. Lichess mode ranks historical usernames. Masters and private profiles use the average fingerprint of each player’s reference games.</p><h2>Classic method</h2>
<p>It compares opening choices in context and move frequencies by turn, color and game phase. Scores are normalized across the roster. A player outside it will still get a closest match.</p>
<h2>Blind test · 12 players</h2>
<p>${db.counts.reduce((a, b) => a + b).toLocaleString('en-US')} training records from <a href="https://www.pgnmentor.com/files.html" target="_blank" rel="noopener">PGN Mentor</a>. We held out 40 games per player, grouping identical first 32 half-moves together across archives.</p>
<table><tr><th>Games</th><th>First choice</th><th>Top 3</th></tr>${db.stats.map((s) => '<tr><td>' + s.n + '</td><td>' + s.hits + '/' + s.total + ' · ' + ((100 * s.hits) / s.total).toFixed(1) + '%</td><td>' + ((100 * s.top3) / s.total).toFixed(1) + '%</td></tr>').join('')}</table>
<p>When we skip the first ten moves by both sides, first-choice accuracy drops to ${db.late.map((s) => ((s.hits * 100) / s.total).toFixed(1) + '%').join(' / ')} respectively. Random guessing gives 8.3% for first choice. Each row reuses the same games in different group sizes. Opening fashions and opponents can reveal the era. These numbers apply only to this archive and roster.</p>
<p>${masters.join(' · ')}</p>
<p>Piece artwork by Cburnett via Wikimedia Commons and chessboard-element, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA</a>. Fingerprint art is decorative.</p>`,
  )
function importForm(enroll) {
  modal(
    enroll ? 'Manage players' : 'Import games',
    `
 ${enroll ? '<p>Add 2 or more players for a private comparison. Use at least 10 games each. Profiles disappear when you reload.</p><div id="list"></div><label>Profile name<input id="name" maxlength="35"></label>' : '<label>Compare against<select id="roster"><option>12 masters · neural</option><option ' + (profiles.size < 2 ? 'disabled' : '') + '>My players (' + profiles.size + ')</option><option>4,096 Lichess accounts · neural</option><option>12 masters · classic</option></select></label>'}
 <label>Target player<select id="color"><option>White in every game</option><option>Black in every game</option><option>Match a PGN name across colors</option></select></label>
 <input id="tag" hidden placeholder="Exact White or Black tag">
 <label>PGN file<input type="file" id="file" accept=".pgn,.txt"></label>
 <label>Or paste PGN<textarea rows="5" id="pgn" placeholder="1. e4 e5 2. Nf3 Nc6 …"></textarea></label>
 <p>Standard chess only. At least 8 full moves per game. Names are used only for side selection. Nothing is uploaded.</p>
 <p id="err" role="alert"></p><button class="primary" id="submit">${enroll ? 'Add player' : 'Analyze games'}</button> <button id="switch">${enroll ? 'Import test games' : 'Manage players'}</button>`,
  )
  if (!enroll)
    $('roster').selectedIndex =
      custom && profiles.size >= 2 ? 1 : mode === 'online' ? 2 : mode === 'classic' ? 3 : 0
  if (enroll)
    for (const [name, g] of profiles) {
      const btn = document.createElement('button')
      btn.textContent = 'Remove ' + name + ' (' + g.length + ')'
      btn.onclick = () => {
        profiles.delete(name)
        importForm(true)
      }
      $('list').append(btn)
    }
  $('switch').onclick = () => importForm(!enroll)
  $('color').onchange = () => ($('tag').hidden = $('color').selectedIndex !== 2)
  $('file').onchange = async () => {
    if ($('file').files[0]) $('pgn').value = await $('file').files[0].text()
  }
  $('submit').onclick = () => {
    try {
      const text = $('pgn').value.trim().replace(/\r/g, '')
      const side = $('color').selectedIndex,
        tag = $('tag').value.trim().toLowerCase()
      const local = !enroll && $('roster').selectedIndex === 1
      if (!text) throw Error('Choose a file or paste moves.')
      if (side === 2 && !tag) throw Error('Enter a name from the PGN.')
      const records = text.split(/\n\s*\n(?=\[|1\s*\.(?!\.)\s*[^\n]*$)/m)
      const input = text.includes('[') ? text.split(/\n(?=\[Event\s+")/) : records
      const seen = new Set(),
        group = []
      const training = new Set(local ? [...profiles.values()].flat().map((g) => g[1]) : [])
      for (const [i, part] of input.entries()) {
        if ((part.match(/\[White\s+"/g) || []).length > 1)
          throw Error('Use an Event header for each game.')
        const chess = new Chess()
        try {
          chess.loadPgn(part.trim())
        } catch {
          throw Error('Cannot read game ' + (i + 1) + '. Check its notation.')
        }
        const h = chess.getHeaders(),
          moves = chess.history()
        if (h.FEN || moves.length < 16)
          throw Error('Game ' + (i + 1) + ' needs a standard start and 8 full moves.')
        const s = side === 2 ? [h.White, h.Black].findIndex((x) => x?.toLowerCase() === tag) : side
        if (s < 0) throw Error('No matching player in game ' + (i + 1) + '.')
        const line = moves.join(' ')
        if (training.has(line))
          throw Error('Game ' + (i + 1) + ' is already in your training data.')
        if (!seen.has(line)) group.push([s, line])
        seen.add(line)
      }
      if (enroll) {
        const name = $('name').value.trim()
        if (!name || profiles.has(name)) throw Error('Choose a unique profile name.')
        if (group.length < 10) throw Error('Use at least 10 distinct games.')
        profiles.set(name, group)
        importForm(true)
        return
      }
      mode = ['masters', 'masters', 'online', 'classic'][$('roster').selectedIndex]
      $('model').value = mode
      custom = local
      player = null
      batch = group
      size = batch.length
      expanded = false
      render()
      $('modal').close()
    } catch (e) {
      $('err').textContent = e.message
    }
  }
}
$('import').onclick = () => importForm(false)
$('profiles').onclick = () => importForm(true)
render()
