/** Zentrale Datentypen der App. */

/** Sprache der Übersetzungszeile unter dem arabischen Text. */
export type TransLang = 'de' | 'en' | 'none'

/** Exportformat. Die Maße sind die tatsächlichen Videomaße. */
export type FormatId = 'portrait' | 'square' | 'landscape'

export const FORMATS: Record<FormatId, { label: string; width: number; height: number }> = {
  portrait: { label: '9:16 · TikTok, Reels, Shorts', width: 1080, height: 1920 },
  square: { label: '1:1 · Instagram Feed', width: 1080, height: 1080 },
  landscape: { label: '16:9 · YouTube', width: 1920, height: 1080 },
}

export interface Surah {
  id: number
  name: string
  transliteration: string
  meaning: string
  type: 'meccan' | 'medinan'
  verses: number
}

/** Ein Vers im Projekt: Text plus die Zeit, zu der er im Audio rezitiert wird. */
export interface VerseClip {
  surah: number
  verse: number
  arabic: string
  translation: string
  /** Sekunden ab Audiobeginn. */
  start: number
  end: number
  /** Der arabische Text in einzelne Wörter zerlegt. */
  words: string[]
  /** Wortgrenzen in Sekunden; Länge = words.length + 1. */
  wordTimes: number[]
}

export type AnimationId = 'fade' | 'rise' | 'blur' | 'none'

/** Wie das gerade rezitierte Wort hervorgehoben wird. */
export type HighlightId = 'off' | 'glow' | 'reveal'

export interface Style {
  /** Schriftgröße des arabischen Textes, relativ zur Videobreite (0.04–0.12). */
  arabicSize: number
  /** Schriftgröße der Übersetzung, relativ zur arabischen Größe. */
  translationScale: number
  arabicColor: string
  translationColor: string
  /** Vertikale Position des Textblocks, 0 = oben, 1 = unten. */
  verticalAlign: number
  animation: AnimationId
  /** Länge der Ein-/Ausblendung in Sekunden. */
  fadeDuration: number
  /** Hervorhebung des gerade rezitierten Wortes. */
  highlight: HighlightId
  /** Farbe des aktiven Wortes. */
  highlightColor: string
  /** Deckkraft der noch nicht rezitierten Wörter, 0–1. */
  dimOpacity: number
  /** Abdunklung des Hintergrunds, 0–1. */
  darken: number
  /** Weichzeichnung des Hintergrunds in Pixeln (bezogen auf 1080px Breite). */
  blur: number
  /** Vignette (dunkle Ecken), 0–1. */
  vignette: number
  /** Textschatten für Lesbarkeit auf hellen Hintergründen, 0–1. */
  shadow: number
  showSurahLabel: boolean
  watermark: string
}

export const DEFAULT_STYLE: Style = {
  arabicSize: 0.105,
  translationScale: 0.42,
  arabicColor: '#ffffff',
  translationColor: '#e8e2d4',
  verticalAlign: 0.5,
  animation: 'fade',
  fadeDuration: 0.45,
  highlight: 'glow',
  highlightColor: '#f5d36b',
  dimOpacity: 0.42,
  darken: 0.45,
  blur: 0,
  vignette: 0.35,
  shadow: 0.6,
  showSurahLabel: true,
  watermark: '',
}

/** Hintergrund: entweder eine hochgeladene Datei oder ein generierter Verlauf. */
export type Background =
  | { kind: 'gradient'; preset: string }
  | { kind: 'image'; url: string; name: string }
  | { kind: 'video'; url: string; name: string }
