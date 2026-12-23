import blitz from './evidence/blitz.json'
import { splitPGN, parseGame, key, collect, enroll } from './database.js'

const $ = (id) => document.getElementById(id)
const wait = () => new Promise((resolve) => setTimeout(resolve, 0))
const count = (n) => n.toLocaleString('en-US')
const sideNames = ['White', 'Black']

export function identification(full, mid, modal, examples, onResult) {
  let library,
    worker,
    revision = 0,
    deck = []
  const cancel = () => {
    revision++
    worker?.terminate()
    worker = null
  }
  $('modal').addEventListener('close', cancel)
  function start(quick = false) {
    modal(
      'Identify a player',
      `
   <p>Export standard games from ChessBase as PGN. All analysis stays in this tab.</p>
   <section class="step"><small>01 &nbsp; REFERENCE DATABASE</small>
    <div id="current"></div>
    <div id="build">
    <label>One or more PGN files<input type="file" accept=".pgn,.txt" id="archive" multiple></label>
    <label>Minimum distinct games per player<input type="number" min="2" step="1" id="minimum" value="10"></label>
    <div class="actions"><button id="train" class="primary">Build fingerprints</button><button id="example">12 masters</button><button id="blitz">Timed blitz demo</button></div>
    <p>Names come from White and Black tags. Include at least two candidates. Timed blitz includes 700 reference games with clocks and Stockfish analysis. The masters demo uses moves alone.</p><label class="include"><input type="checkbox" id="extra"> Add 12 demo players for comparison</label><p>Use this when you only have one player’s archive.</p></div>
    <p id="status" role="status"></p>
   </section>
   <fieldset class="step" id="probe" disabled><small>02 &nbsp; UNSEEN GAMES</small>
    <label>PGN files from one player<input type="file" accept=".pgn,.txt" id="query" multiple></label>
    <label>Or paste one or more games<textarea id="queryText" rows="3" placeholder="1. e4 c5 2. Nf3 d6 …"></textarea></label>
    <label>Target side<select id="target"><option>White throughout</option><option>Black throughout</option><option>Mixed · specify each side</option></select></label>
    <label id="mix" hidden>Colors in game order, e.g. W B B W<input id="colors" placeholder="W B B W" autocomplete="off"></label>
    <div class="actions"><button id="predict" class="primary">Identify player →</button><button id="sampleQuery">Draw random game</button></div>
    <p>Use at least 16 full moves. Scoring ignores names, ratings and results. Clock tags are read automatically. For engine comparisons, annotate both PGNs with the included Stockfish helper.</p>
   </fieldset><p id="queryError" role="alert"></p>`,
    )
    const status = $('status')
    function ready() {
      $('build').hidden = true
      $('probe').disabled = false
      $('sampleQuery').hidden = !library.demo
      const summary = document.createElement('summary')
      summary.textContent =
        count(library.names.length) + ' players · ' + count(library.seen.size) + ' games'
      const details = document.createElement('details')
      details.append(summary)
      library.names.forEach((name, i) => {
        const line = document.createElement('div')
        line.textContent = name + ' · ' + count(library.counts[i])
        details.append(line)
      })
      const replace = document.createElement('button')
      replace.textContent = 'Change database'
      replace.onclick = () => {
        $('build').hidden = false
        $('current').replaceChildren()
        $('probe').disabled = true
        status.textContent = ''
      }
      $('current').replaceChildren(details, replace)
      status.textContent = library.bad
        ? library.bad + ' short, invalid or unsupported games skipped.'
        : ''
    }
    if (library) ready()
    function build(demo, onReady) {
      const minimum = demo ? 10 : Number($('minimum').value)
      if (!Number.isInteger(minimum) || minimum < 2) {
        status.textContent = 'Choose a minimum of 2 or more games.'
        return
      }
      const extra = !demo && $('extra').checked
      const files = demo ? [true] : [...$('archive').files]
      if (!files.length) {
        status.textContent = 'Select a PGN export first.'
        return
      }
      if (!demo && $('extra').checked && minimum > 100) {
        status.textContent = 'Demo players have 100 games each. Lower the minimum to include them.'
        return
      }
      const ticket = ++revision
      $('train').disabled = $('blitz').disabled = $('example').disabled = true
      const fail = (msg) => {
        status.textContent = msg
        $('train').disabled = $('blitz').disabled = $('example').disabled = false
        worker?.terminate()
      }
      status.textContent = 'Reading games…'
      const url = URL.createObjectURL(new Blob([IMPORT_WORKER], { type: 'text/javascript' }))
      worker = new Worker(url)
      URL.revokeObjectURL(url)
      worker.onerror = () => fail('The local PGN reader failed. Try a smaller PGN file.')
      worker.onmessage = async ({ data: { error, records, bad, total } }) => {
        if (error) return fail(error)
        if (!records) {
          status.textContent = 'Checked ' + count(total) + ' games…'
          return
        }
        worker.terminate()
        if (extra) {
          const enrolled = collect(records, minimum)
          if (!enrolled.names.length)
            return fail(
              'No uploaded player reached the minimum. Check the name tags or lower the threshold.',
            )
          const ids = new Set(enrolled.names.map((x) => x.toLowerCase()))
          records.push(
            ...REFERENCE_ROWS.filter((g) => !g.players.some((name) => ids.has(name.toLowerCase()))),
          )
        }
        const data = collect(records, minimum)
        if (data.names.length < 2)
          return fail(
            'Found ' +
              data.names.length +
              ' qualifying players in ' +
              count(data.seen.size) +
              ' games. Add another player’s archive or lower the minimum. Skipped ' +
              bad +
              ' games.',
          )
        const n = data.groups.reduce((a, g) => a + g.length, 0)
        try {
          status.textContent = 'Building ' + data.names.length + ' fingerprints…'
          const predict = await enroll(data, full, mid, async (done) => {
            if (ticket !== revision) throw Error('Cancelled')
            status.textContent = 'Encoding player games · ' + count(done) + ' / ' + count(n)
            await wait()
          })
          if (ticket !== revision) return
          $('quickBlitz').hidden = demo !== 'blitz'
          $('quickBlitz').textContent = 'Next blitz game'
          deck = []
          library = {
            names: data.names,
            seen: data.seen,
            counts: data.groups.map((g) => g.length),
            predict,
            demo,
            bad,
          }
          $('train').disabled = $('blitz').disabled = $('example').disabled = false
          ready()
          onReady?.()
        } catch (e) {
          if (ticket === revision) fail(e.message)
        }
      }
      if (demo)
        worker.onmessage({
          data: { records: demo === 'blitz' ? blitz.refs : REFERENCE_ROWS, bad: 0 },
        })
      else worker.postMessage(files)
    }
    $('train').onclick = () => build(false)
    $('example').onclick = () => build(true)
    $('blitz').onclick = () => build('blitz')
    let answer = ''
    function clear() {
      answer = ''
      $('queryError').textContent = ''
    }
    $('queryText').oninput = () => {
      clear()
      $('query').value = ''
    }
    $('target').onchange = () => {
      clear()
      $('mix').hidden = $('target').selectedIndex !== 2
    }
    $('query').onchange = async () => {
      clear()
      const list = [...$('query').files]
      if (!list.length) return
      $('predict').disabled = true
      try {
        $('queryText').value = (await Promise.all(list.map((f) => f.text()))).join('\n\n')
        $('queryError').textContent =
          splitPGN($('queryText').value).length +
          ' games loaded. Check the target side before scoring.'
      } catch {
        $('queryText').value = ''
        $('queryError').textContent = 'Could not read the selected files.'
      } finally {
        $('predict').disabled = false
      }
    }
    $('sampleQuery').onclick = () => {
      if (!deck.length) deck = (library.demo === 'blitz' ? blitz.tests : examples).slice()
      const [example] = deck.splice(Math.floor(Math.random() * deck.length), 1)
      $('query').value = ''
      $('queryText').value =
        example.pgn ??
        example.moves
          .split(' ')
          .map((m, i) => (i % 2 ? m : 1 + i / 2 + '. ' + m))
          .join(' ') + ' *'
      $('target').selectedIndex = example.side
      $('mix').hidden = true
      clear()
      answer = example.name
      $('queryError').textContent = 'Random game · identify ' + sideNames[example.side]
    }
    $('predict').onclick = () => {
      try {
        const list = splitPGN($('queryText').value)
        if (!list.length) throw Error('Load one or more games.')
        const side = $('target').selectedIndex
        const colors = $('colors')
          .value.toUpperCase()
          .replace(/[\s,]+/g, '')
        if (side === 2 && (!/^[WB]+$/.test(colors) || colors.length !== list.length))
          throw Error('Enter one W or B for each of the ' + list.length + ' games.')
        const seen = new Set(),
          labels = new Set()
        const records = list.map((text, i) => {
          const { line, players, evidence } = parseGame(text)
          const signature = key(line)
          if (library.seen.has(signature))
            throw Error(
              'Game ' +
                (i + 1) +
                ' or its first 48 turns already appears in the reference database. Choose another game.',
            )
          if (seen.has(signature))
            throw Error('Game ' + (i + 1) + ' repeats a query. Use distinct games.')
          seen.add(signature)
          const color = side === 2 ? Number(colors[i] === 'B') : side
          labels.add(players[color])
          return [color, line, evidence?.[color]]
        })
        const label = answer || (labels.size === 1 ? [...labels][0] : '')
        onResult(library, records, label === '?' ? '' : label)
        $('modal').close()
      } catch (e) {
        $('queryError').textContent = e.message
      }
    }
    if (quick === true) {
      const draw = () => {
        $('sampleQuery').click()
        $('predict').click()
      }
      if (library?.demo === 'blitz') draw()
      else if (!library) build('blitz', draw)
    }
  }
  return start
}
