/** Lädt die Quran-Daten aus public/data — pro Sure eine Datei, mit Cache. */
import type { Surah, TransLang } from '../types'

const base = import.meta.env.BASE_URL

let surahCache: Promise<Surah[]> | null = null
const textCache = new Map<string, Promise<string[]>>()

export function loadSurahs(): Promise<Surah[]> {
  surahCache ??= fetch(`${base}data/surahs.json`).then((r) => {
    if (!r.ok) throw new Error('Surenverzeichnis konnte nicht geladen werden')
    return r.json()
  })
  return surahCache
}

/** Alle Verse einer Sure in der gewünschten Sprache ('ar' | 'de' | 'en'). */
export function loadSurahText(lang: 'ar' | 'de' | 'en', surah: number): Promise<string[]> {
  const key = `${lang}/${surah}`
  let p = textCache.get(key)
  if (!p) {
    p = fetch(`${base}data/${key}.json`).then((r) => {
      if (!r.ok) throw new Error(`Sure ${surah} (${lang}) konnte nicht geladen werden`)
      return r.json()
    })
    textCache.set(key, p)
  }
  return p
}

/** Arabischer Text + Übersetzung für einen Versbereich (beide Grenzen inklusive). */
export async function loadVerseRange(
  surah: number,
  from: number,
  to: number,
  lang: TransLang,
): Promise<{ verse: number; arabic: string; translation: string }[]> {
  const [arabic, translation] = await Promise.all([
    loadSurahText('ar', surah),
    lang === 'none' ? Promise.resolve<string[]>([]) : loadSurahText(lang, surah),
  ])
  const out = []
  for (let v = from; v <= to; v++) {
    out.push({
      verse: v,
      arabic: arabic[v - 1] ?? '',
      translation: translation[v - 1] ?? '',
    })
  }
  return out
}

/** Arabische Ziffern für die Versnummer im Endzeichen ۝ */
export function arabicNumber(n: number): string {
  return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
}
