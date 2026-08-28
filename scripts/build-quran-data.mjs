/**
 * Baut aus den Rohquellen in data-src/ die App-Daten in public/data/.
 *
 *   node scripts/build-quran-data.mjs
 *
 * Ergebnis:
 *   public/data/surahs.json      -> Verzeichnis aller 114 Suren (Metadaten)
 *   public/data/ar/<surah>.json  -> arabischer Text (Uthmani, Hafs)
 *   public/data/de/<surah>.json  -> deutsche Übersetzung (Bubenheim & Elyas)
 *   public/data/en/<surah>.json  -> englische Übersetzung (Saheeh International)
 *
 * Pro Sure eine Datei, damit die App immer nur das lädt, was gerade
 * gebraucht wird (statt 5 MB am Stück).
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = (f) => JSON.parse(readFileSync(join(root, 'data-src', f), 'utf8'))

const editions = {
  ar: src('ara-quranuthmanihaf.json').quran,
  de: src('deu-frankbubenheima.json').quran,
  en: src('eng-ummmuhammad.json').quran,
}
const chapters = src('chapters-index.json')
const chaptersEn = src('chapters-index-en.json')

const out = join(root, 'public', 'data')
rmSync(out, { recursive: true, force: true })

// Verse nach Sure gruppieren, Reihenfolge über die Versnummer erzwingen.
for (const [lang, verses] of Object.entries(editions)) {
  if (verses.length !== 6236) throw new Error(`${lang}: ${verses.length} Verse statt 6236`)
  const bySurah = new Map()
  for (const v of verses) {
    if (!bySurah.has(v.chapter)) bySurah.set(v.chapter, [])
    bySurah.get(v.chapter)[v.verse - 1] = v.text.trim()
  }
  mkdirSync(join(out, lang), { recursive: true })
  for (const [surah, texts] of bySurah) {
    if (texts.some((t) => t === undefined)) throw new Error(`${lang}: Lücke in Sure ${surah}`)
    writeFileSync(join(out, lang, `${surah}.json`), JSON.stringify(texts))
  }
}

const meaning = new Map(chaptersEn.map((c) => [c.id, c.translation]))
const surahs = chapters.map((c) => ({
  id: c.id,
  name: c.name,
  transliteration: c.transliteration,
  meaning: meaning.get(c.id) ?? '',
  type: c.type, // meccan | medinan
  verses: c.total_verses,
}))
const total = surahs.reduce((n, s) => n + s.verses, 0)
if (total !== 6236) throw new Error(`Verszahlen ergeben ${total} statt 6236`)
writeFileSync(join(out, 'surahs.json'), JSON.stringify(surahs))

console.log(`OK: 114 Suren, ${total} Verse, Sprachen: ${Object.keys(editions).join(', ')}`)
