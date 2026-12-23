import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1300, height: 960 } })
  const errors = []
  p.on('pageerror', (e) => {
    console.log(e)
    errors.push(e)
  })
  p.on('console', (e) => {
    if (e.type() === 'error') console.log(e.text())
  })
  await p.goto(new URL('../index.html', import.meta.url).href)
  await p.click('#identify')
  if (process.env.DEMO) {
    await p.click('#example')
  } else {
    await p.setInputFiles('#archive', 'demo/reference.pgn')
    await p.click('#train')
  }
  await p.waitForSelector('#current summary', { timeout: 90000 })
  console.log(await p.innerText('#current summary'), await p.innerText('#status'))
  assert.match(await p.innerText('#current summary'), /12 players · 1,200 games/)
  await p.fill('#queryText', fs.readFileSync('demo/reference.pgn', 'utf8').split('\n\n[Event')[0])
  await p.click('#predict')
  assert.match(await p.innerText('#queryError'), /already/)
  if (process.env.DEMO) await p.click('#sampleQuery')
  else await p.setInputFiles('#query', 'demo/game-1-white.pgn')
  await p.waitForFunction(() => document.querySelector('#queryText').value.includes('1. '))
  await p.screenshot({ path: '/tmp/import.png' })
  await p.click('#predict')
  await p.waitForSelector('#modal', { state: 'hidden' })
  console.log('Prediction', await p.innerText('#winner'))
  if (!process.env.DEMO)
    assert.equal((await p.innerText('#winner')).replace(/\s+/g, ' '), 'Bobby Fischer')
  await p.screenshot({ path: '/tmp/result.png', fullPage: true })
  if (process.env.DEMO) {
    await p.click('#reveal')
    assert.match(await p.innerText('#answer'), /rank [0-9]+/)
  } else assert.match(await p.innerText('#answer'), /Anonymous/)
  await p.check('#late')
  assert.match(await p.innerText('#clueTitle'), /Middlegame/)
  await p.click('#shuffle')
  await p.selectOption('#target', { index: 1 })
  await p.setInputFiles('#query', 'demo/game-2-black.pgn')
  await p.waitForFunction(() => document.querySelector('#queryText').value.includes('1. '))
  await p.click('#predict')
  await p.waitForSelector('#modal', { state: 'hidden' })
  assert.match(await p.innerText('#side'), /Black/)
  await p.setViewportSize({ width: 375, height: 812 })
  await p.click('#identify')
  await p.screenshot({ path: '/tmp/mobile-import.png' })
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
