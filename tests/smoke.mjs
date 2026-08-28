/**
 * End-to-End-Prüfung im echten Browser:
 * Seite laden -> Audio hochladen -> Auto-Sync prüfen -> Video exportieren.
 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const shots = 'tests/screenshots'
mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForSelector('select')
await page.waitForFunction(() => document.fonts.check('40px "Amiri Quran"'), null, { timeout: 15000 })
await page.waitForTimeout(500)
await page.screenshot({ path: `${shots}/01-start.png`, fullPage: true })

// Sure 112, Verse 1–4 sind Voreinstellung. Audio hochladen.
await page.setInputFiles('input[type="file"][accept="audio/*"]', 'tests/test-recitation.wav')
await page.waitForSelector('canvas.timeline', { timeout: 15000 })
await page.waitForTimeout(800)

const timings = await page.evaluate(() =>
  [...document.querySelectorAll('.verse-row')].map((r) => r.lastElementChild.textContent),
)
console.log('Verszeiten nach Auto-Sync:', timings)
if (timings.length !== 4) throw new Error(`Erwartet 4 Verse, bekommen ${timings.length}`)

await page.screenshot({ path: `${shots}/02-audio.png`, fullPage: true })

// Wiedergabe kurz starten, damit ein Vers im Bild steht.
await page.click('.transport button')
await page.waitForTimeout(1500)
await page.click('.transport button')
await page.screenshot({ path: `${shots}/03-preview.png`, fullPage: true })
await page.locator('.preview-frame canvas').screenshot({ path: `${shots}/04-frame.png` })

// Export starten.
const exportButton = page.getByRole('button', { name: 'Video erstellen' })
await exportButton.click()
await page.waitForSelector('a[download]', { timeout: 180000 })
const info = await page.evaluate(async () => {
  const a = document.querySelector('a[download]')
  const res = await fetch(a.href)
  const buffer = await res.arrayBuffer()
  return {
    name: a.getAttribute('download'),
    size: buffer.byteLength,
    bytes: [...new Uint8Array(buffer)],
  }
})
writeFileSync(`${shots}/${info.name}`, Buffer.from(info.bytes))
console.log('Export:', { name: info.name, size: info.size })
if (info.size < 20000) throw new Error(`Videodatei zu klein: ${info.size} Bytes`)
await page.screenshot({ path: `${shots}/05-export.png`, fullPage: true })

if (errors.length) {
  console.log('Konsolenfehler:')
  errors.forEach((e) => console.log('  -', e))
}
await browser.close()
console.log(errors.length ? 'FERTIG MIT FEHLERN' : 'ALLES OK')
process.exit(errors.length ? 1 : 0)
