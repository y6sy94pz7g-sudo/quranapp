/** Prüft die Wort-für-Wort-Darstellung: mehrere Zeitpunkte innerhalb eines Verses. */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const shots = 'tests/screenshots'
mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1400, height: 1100 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForSelector('select')
await page.waitForFunction(() => document.fonts.check('40px "Amiri Quran"'), null, { timeout: 15000 })
await page.setInputFiles('input[type="file"][accept="audio/*"]', 'tests/test-recitation.wav')
await page.waitForSelector('canvas.timeline')
await page.waitForTimeout(600)

// Vers 4 hat fünf Wörter — gut zu erkennen, ob die Reihenfolge stimmt.
const info = await page.evaluate(() => {
  const store = window.__store
  return store ? store.getState().clips.map((c) => ({ verse: c.verse, words: c.words, wordTimes: c.wordTimes })) : null
})
console.log(JSON.stringify(info?.at(-1), null, 1))

const times = info ? info.at(-1).wordTimes : []
for (let i = 0; i < Math.max(0, times.length - 1); i++) {
  const mid = (times[i] + times[i + 1]) / 2
  await page.evaluate((t) => window.__player.getState().seek(t), mid)
  await page.waitForTimeout(160)
  await page.locator('.preview-frame canvas').screenshot({ path: `${shots}/word-${i + 1}.png` })
}

await page.screenshot({ path: `${shots}/06-wordeditor.png`, fullPage: true })
await browser.close()
if (errors.length) {
  errors.forEach((e) => console.log('FEHLER:', e))
  process.exit(1)
}
console.log('Visuell OK')
