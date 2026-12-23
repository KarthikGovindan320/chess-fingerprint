import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2] || new URL('../index.html', import.meta.url).href
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  const response = await page.goto(url, { timeout: 90000 })
  assert(response.ok())
  assert.equal(await page.locator('.square').count(), 64)
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  for (let i = 0; i < 2; i++) {
    await page.click('#quickBlitz')
    await page.waitForSelector('#modal', { state: 'hidden', timeout: 120000 })
    await page.waitForSelector('#reveal', { timeout: 120000 })
    assert.match(await page.innerText('#summary'), /^1 game /)
    assert(await page.isChecked('#timing'))
    await page.click('#reveal')
    assert.match(await page.innerText('#answer'), /rank [1-7]/)
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  console.log('Two single-game blitz trials, timing, mobile layout and reveal passed.')
} finally {
  await browser.close()
}
