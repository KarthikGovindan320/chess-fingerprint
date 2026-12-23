import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import db from './model.json' with { type: 'json' }
import { rank } from './model.js'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1300, height: 960 } })
  p.setDefaultTimeout(3000)
  const errors = []
  p.on('pageerror', (e) => {
    console.log(e)
    errors.push(e)
  })
  await p.goto(new URL('./index.html', import.meta.url).href)
  await p.screenshot({ path: '/tmp/chess.png', fullPage: true })
  assert.equal(await p.locator('.square').count(), 64)
  await p.click('#reveal')
  assert.match(await p.innerText('#answer'), /#/)
  await p.click('[data-size="30"]')
  await p.click('#results')
  await p.click('#close')
  await p.selectOption('#model', 'masters')
  await p.selectOption('#model', 'classic')
  await p.click('#reveal')
  assert.match(await p.innerText('#answer'), /Fischer/)
  await p.click('#expand')
  assert.equal(await p.locator('.result').count(), 12)
  await p.click('[data-size="10"]')
  await p.click('#end')
  await p.click('#start')
  assert.equal(await p.innerText('#move'), 'Start')
  await p.click('.clue >> nth=0')
  await p.check('#late')
  assert.equal(await p.locator('.clue').count(), 0)
  await p.uncheck('#late')
  await p.click('#shuffle')
  await p.click('#about')
  await p.click('#close')
  await p.setViewportSize({ width: 375, height: 812 })
  await p.screenshot({ path: '/tmp/phone.png', fullPage: true })
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  await p.click('#import')
  await p.fill('#pgn', 'invalid moves')
  await p.click('#submit')
  assert(await p.innerText('#err'))
  await p.click('#switch')
  function pgn([s, m]) {
    return (
      '[Event "test"]\n[White "' +
      (s ? 'Opponent' : 'Target') +
      '"]\n[Black "' +
      (s ? 'Target' : 'Opponent') +
      '"]\n\n' +
      m
        .split(' ')
        .map((x, i) => (i % 2 ? x : i / 2 + 1 + '. ' + x))
        .join(' ') +
      ' *'
    )
  }
  for (const j of [3, 4]) {
    await p.fill('#name', 'Player ' + j)
    await p.selectOption('#color', { index: 2 })
    await p.fill('#tag', 'Target')
    await p.fill('#pgn', db.test[j].slice(0, 20).map(pgn).join('\n\n'))
    await p.click('#submit')
    assert.equal(await p.innerText('#err'), '')
  }
  await p.click('#switch')
  await p.selectOption('#roster', { index: 1 })
  await p.fill('#pgn', pgn(db.test[4][0]))
  await p.click('#submit')
  assert.match(await p.innerText('#err'), /training/)
  await p.fill('#pgn', pgn(db.test[4][21]))
  await p.click('#submit')
  assert.equal(await p.locator('.result').count(), 2)
  assert.deepEqual(errors, [])
  for (const { n, hits } of db.stats) {
    let count = 0
    db.test.forEach((games, id) => {
      for (let i = 0; i < 40; i += n)
        count += rank(db.weights, 12, games.slice(i, i + n))[0].id === id
    })
    assert.equal(count, hits)
  }
  console.log('Replay, import, custom profiles and benchmark passed')
} finally {
  await browser.close()
}
