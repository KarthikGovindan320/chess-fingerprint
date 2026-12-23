import { chromium } from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
})
try {
  const p = await browser.newPage()
  p.on('pageerror', console.error)
  await p.goto(new URL('../index.html', import.meta.url).href)
  await p.click('#identify')
  await p.setInputFiles('#archive', 'data/kit/reference-3500.pgn')
  await p.click('#train')
  await p.waitForSelector('#current summary', { timeout: 180000 })
  console.log(await p.innerText('#current summary'), await p.innerText('#status'))
  let hits = 0,
    top3 = 0
  const results = ['Game,Actual,Prediction,Rank']
  for (const row of fs.readFileSync('data/singles/answers.txt', 'utf8').split('\n')) {
    const [file, name] = row.split('   ')
    await p.setInputFiles('#query', 'data/singles/' + file)
    await p.waitForFunction(() =>
      document.querySelector('#queryError').textContent.includes('1 games loaded'),
    )
    await p.selectOption('#target', { index: +file.includes('black') })
    await p.click('#predict')
    if (await p.isVisible('#modal')) throw Error(file + ' ' + (await p.innerText('#queryError')))
    await p.click('#expand')
    const names = await p.locator('.result strong').allTextContents()
    assert.equal(names.length, 7)
    const rank = names.indexOf(name) + 1
    assert(rank > 0)
    hits += rank === 1
    top3 += rank <= 3
    results.push([file, name, names[0], rank].join(','))
    await p.click('#shuffle')
  }
  fs.writeFileSync('demo/predictions.csv', results.join('\n') + '\n')
  console.log('Single-game correct', hits, top3)
  assert.deepEqual([hits, top3], [74, 115])
  const scores = []
  for (const row of fs.readFileSync('data/kit/answers.txt', 'utf8').split('\n')) {
    const [file, name] = row.split('   ')
    await p.setInputFiles('#query', 'data/kit/' + file)
    await p.waitForFunction(() =>
      document.querySelector('#queryError').textContent.includes('5 games loaded'),
    )
    await p.selectOption('#target', { index: 2 })
    await p.fill('#colors', file.slice(-9, -4))
    await p.click('#predict')
    if (await p.isVisible('#modal')) throw Error(file + ' ' + (await p.innerText('#queryError')))
    const pred = (await p.innerText('#winner')).replace(/\s+/g, ' ')
    console.log(file, pred, name)
    scores.push(pred === name)
    await p.click('#shuffle')
  }
  console.log('Correct', scores.filter(Boolean).length)
  assert.equal(scores.filter(Boolean).length, 26)
} finally {
  await browser.close()
}
