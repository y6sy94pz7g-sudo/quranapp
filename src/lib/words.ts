/**
 * Wortzeiten: wann wird welches Wort rezitiert?
 *
 * Ohne Spracherkennung, dafür kostenlos und offline. Zwei Bausteine:
 *
 * 1. Gewicht je Wort — wie lange dauert es ausgesprochen? Lange Vokale
 *    (ا و ي), Schadda und das hochgestellte Alif verlängern deutlich.
 * 2. Verlauf der Lautstärke — die Zeit wird entlang der tatsächlich
 *    gesprochenen Energie verteilt. Pausen im Vers verbrauchen so kein
 *    Wortbudget, und gedehnte Stellen bekommen von selbst mehr Zeit.
 */
import type { Envelope } from './audio'

/** Vokalzeichen und Rezitationsmarken — sie haben keine eigene Sprechdauer. */
const DIACRITICS = /[\u064B-\u0655\u0640\u0670\u06D6-\u06ED]/g
/** Arabische Buchstaben (ohne Zeichen). */
const LETTER = /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3]/
/** Lange Vokale — sie dehnen die Aussprache. */
const LONG_VOWELS = /[\u0627\u0648\u064A\u0649\u0622\u0671]/g
/** Schadda (Verdopplung). */
const SHADDA = /\u0651/g
/** Hochgestelltes Alif — klingt wie ein langes a. */
const SUPERSCRIPT_ALEF = /\u0670/g

export function splitWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean)
}

/** Geschätzte Sprechdauer eines Wortes in willkürlichen Einheiten. */
export function wordWeight(word: string): number {
  const bare = word.replace(DIACRITICS, '')
  const letters = [...bare].filter((c) => LETTER.test(c)).length
  const long = (bare.match(LONG_VOWELS) ?? []).length
  const shadda = (word.match(SHADDA) ?? []).length
  const superscript = (word.match(SUPERSCRIPT_ALEF) ?? []).length
  return Math.max(1, letters + long * 1.1 + shadda * 0.6 + superscript * 0.9)
}

/**
 * Verteilt einen Verszeitraum auf seine Wörter.
 * Ergebnis: Grenzen in Sekunden, Länge = Anzahl Wörter + 1.
 */
export function estimateWordTimes(
  words: string[],
  start: number,
  end: number,
  envelope: Envelope | null,
  /** 0 = rein nach Gewicht, 1 = rein nach Lautstärkeverlauf. */
  energyShare = 0.7,
): number[] {
  const n = words.length
  if (n === 0) return [start, end]
  const duration = Math.max(0.05, end - start)

  const weights = words.map(wordWeight)
  const totalWeight = weights.reduce((a, b) => a + b, 0)
  const cumulativeWeight: number[] = [0]
  for (const w of weights) cumulativeWeight.push(cumulativeWeight.at(-1)! + w)

  // Rein nach Gewicht verteilt — Rückfalllösung ohne Audio.
  const byWeight = cumulativeWeight.map((c) => start + (c / totalWeight) * duration)
  if (!envelope || n === 1) return byWeight

  // Kumulierte Energie im Versfenster.
  const fromFrame = Math.max(0, Math.floor(start / envelope.hop))
  const toFrame = Math.min(envelope.db.length, Math.ceil(end / envelope.hop))
  const frames = toFrame - fromFrame
  if (frames < n * 2) return byWeight

  const cumulative = new Float64Array(frames + 1)
  for (let i = 0; i < frames; i++) {
    // dB zurück in Amplitude, gestaucht: laute Stellen sollen nicht alles dominieren.
    const amp = Math.pow(10, envelope.db[fromFrame + i] / 20)
    cumulative[i + 1] = cumulative[i] + Math.pow(Math.max(amp, 1e-5), 0.6)
  }
  const totalEnergy = cumulative[frames]
  if (totalEnergy <= 0) return byWeight

  const byEnergy: number[] = [start]
  let frame = 0
  for (let k = 1; k < n; k++) {
    const target = (cumulativeWeight[k] / totalWeight) * totalEnergy
    while (frame < frames && cumulative[frame + 1] < target) frame++
    byEnergy.push(start + (frame / frames) * duration)
  }
  byEnergy.push(end)

  // Beide Schätzungen mischen und aufsteigende Reihenfolge sicherstellen.
  const minStep = duration / (n * 6)
  const out = byEnergy.map((t, i) => t * energyShare + byWeight[i] * (1 - energyShare))
  for (let i = 1; i < out.length; i++) {
    out[i] = Math.min(Math.max(out[i], out[i - 1] + minStep), end)
  }
  out[0] = start
  out[out.length - 1] = end
  return out
}
