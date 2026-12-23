import assert from 'node:assert/strict'
import { annotations, auxiliary } from './signals.js'
import { parseGame, collect } from '../database.js'
import demo from './blitz.json' with { type: 'json' }
import fs from 'node:fs'
import { chromium } from 'playwright'

// Separate clocks, increment, missing samples, and explicit elapsed time.
const records = []
for (let i = 1; i <= 16; i++)
  for (const side of [0, 1]) {
    const t = 60 - i * (side ? 1 : 2)
    records.push({
      fen: 'board ' + (side ? 'w' : 'b') + ' - - 0 ' + (i + side),
      comment: '[%clk 0:00:' + t + ']',
    })
  }
const [w, b] = annotations(records, '60+2', 32)
assert(Math.abs(Math.expm1(w.timing[0]) - 4) < 1e-6)
assert(Math.abs(Math.expm1(b.timing[0]) - 3) < 1e-6)
assert.equal(annotations(records, '?', 32)[0].timing, null)
assert.equal(annotations(records.slice(0, 10), '60+2', 32)[1].timing, null)
assert.equal(
  annotations(
    records.filter((_, i) => i !== 6),
    '60+2',
    32,
  )[0].timed,
  13,
)
const elapsed = annotations(
  records.map((r) => ({ ...r, comment: '[%emt 0:00:02.5]' })),
  '?',
  32,
)
assert(Math.abs(Math.expm1(elapsed[0].timing[0]) - 2.5) < 1e-6)
const evidence = auxiliary(collect(demo.refs, 10).groups)
const sample = demo.tests[0]
const g = parseGame(sample.pgn).evidence[sample.side]
assert.equal(evidence({ ...g, control: '60+0' }, 'timing'), null)
assert.equal(evidence(g, 'engine').length, 7)
assert.equal(evidence(null, 'timing'), null)
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1300, height: 970 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e))
  await p.goto(new URL('../index.html', import.meta.url).href)
  await p.click('#identify')
  await p.click('#blitz')
  await p.waitForSelector('#current summary', { timeout: 120000 })
  assert.match(await p.innerText('#current summary'), /7 players · 700 games/)
  await p.click('#sampleQuery')
  await p.click('#predict')
  await p.waitForSelector('#modal', { state: 'hidden' })
  await p.click('#reveal')
  assert.match(await p.innerText('#answer'), /rank [1-7]/)
  await p.click('#shuffle')
  await p.setInputFiles('#query', {
    name: 'blind.pgn',
    mimeType: 'application/x-chess-pgn',
    buffer: Buffer.from(sample.pgn),
  })
  await p.waitForFunction(() => document.querySelector('#queryText').value.includes('%clk'))
  await p.selectOption('#target', { index: sample.side })
  await p.click('#predict')
  await p.waitForSelector('#modal', { state: 'hidden' })
  const row = fs.readFileSync('evidence/timed.csv', 'utf8').split('\n')[1].split(',')
  for (const [timing, engine, col] of [
    [false, false, 3],
    [true, false, 5],
    [false, true, 7],
    [true, true, 9],
  ]) {
    await p.locator('#timing').setChecked(timing)
    await p.locator('#engine').setChecked(engine)
    assert.equal(await p.innerText('#winner'), row[col])
    if (timing && !engine) await p.screenshot({ path: '/tmp/chess-clock.png', fullPage: true })
    assert.equal(await p.locator('.clue').count(), 3 + Number(timing) + Number(engine))
  }
  await p.screenshot({ path: '/tmp/chess-timed.png', fullPage: true })
  await p.check('#policy')
  assert.equal(await p.locator('.clue').count(), 6)
  assert.equal(await p.locator('#forecasts span').count(), 12)
  await p.click('#start')
  if (sample.side) await p.click('#nextTurn')
  const before = await p.innerText('#forecasts')
  await p.selectOption('#candidate', { index: 1 })
  assert.notEqual(await p.innerText('#forecasts'), before)
  assert.equal(await p.innerText('#played'), '')
  await p.click('#actualMove')
  assert.match(await p.innerText('#played'), /^Played /)
  await p.click('#nextTurn')
  assert.equal(await p.innerText('#played'), '')
  await p.check('#late')
  assert(await p.isDisabled('#policy'))
  assert(await p.isDisabled('#engine'))
  await p.setViewportSize({ width: 375, height: 812 })
  await p.uncheck('#late')
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log('Clock parsing, signal coverage and four browser rankings passed')
} finally {
  await browser.close()
}
