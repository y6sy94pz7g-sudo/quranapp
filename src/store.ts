/** Zustand der App an einer Stelle — damit Vorschau und Export dieselben Daten sehen. */
import { create } from 'zustand'
import {
  DEFAULT_STYLE,
  FORMATS,
  type Background,
  type FormatId,
  type Style,
  type Surah,
  type TransLang,
  type VerseClip,
} from './types'
import { loadSurahs, loadVerseRange } from './lib/quran'
import { autoSegment, buildEnvelope, decodeAudioFile, type Envelope } from './lib/audio'
import { PREROLL, TAIL } from './lib/render'
import { estimateWordTimes, splitWords } from './lib/words'

interface AppState {
  surahs: Surah[]
  surahsError: string | null

  surah: number
  from: number
  to: number
  lang: TransLang
  format: FormatId

  /** Verse mit Text und Zeiten — die Grundlage für Vorschau und Export. */
  clips: VerseClip[]

  audioName: string | null
  audioUrl: string | null
  audioBuffer: AudioBuffer | null
  envelope: Envelope | null
  audioError: string | null
  audioLoading: boolean

  background: Background
  style: Style

  init: () => Promise<void>
  setSelection: (surah: number, from: number, to: number) => Promise<void>
  setLang: (lang: TransLang) => Promise<void>
  setFormat: (format: FormatId) => void
  loadAudio: (file: File) => Promise<void>
  clearAudio: () => void
  resync: () => void
  setBoundary: (index: number, time: number) => void
  setWordTimes: (clipIndex: number, times: number[]) => void
  resyncWords: (clipIndex: number) => void
  setBackground: (bg: Background) => void
  patchStyle: (patch: Partial<Style>) => void
  resetStyle: () => void
}

/** Berechnet die Wortzeiten eines Verses neu. */
function retimeWords(clip: VerseClip, envelope: Envelope | null): VerseClip {
  return { ...clip, wordTimes: estimateWordTimes(clip.words, clip.start, clip.end, envelope) }
}

/** Verteilt die Verse gleichmäßig, solange noch kein Audio da ist. */
function placeholderTimings(count: number): { start: number; end: number }[] {
  const perVerse = 4
  return Array.from({ length: count }, (_, i) => ({
    start: i * perVerse,
    end: (i + 1) * perVerse,
  }))
}

export const useApp = create<AppState>((set, get) => ({
  surahs: [],
  surahsError: null,
  surah: 112,
  from: 1,
  to: 4,
  lang: 'de',
  format: 'portrait',
  clips: [],
  audioName: null,
  audioUrl: null,
  audioBuffer: null,
  envelope: null,
  audioError: null,
  audioLoading: false,
  background: { kind: 'gradient', preset: 'night' },
  style: { ...DEFAULT_STYLE },

  async init() {
    try {
      const surahs = await loadSurahs()
      set({ surahs, surahsError: null })
      await get().setSelection(get().surah, get().from, get().to)
    } catch (e) {
      set({ surahsError: e instanceof Error ? e.message : 'Daten konnten nicht geladen werden' })
    }
  },

  async setSelection(surah, from, to) {
    const meta = get().surahs.find((s) => s.id === surah)
    const max = meta?.verses ?? 286
    const f = Math.min(Math.max(1, from), max)
    const t = Math.min(Math.max(f, to), max)
    const verses = await loadVerseRange(surah, f, t, get().lang)
    const timings = placeholderTimings(verses.length)
    set({
      surah,
      from: f,
      to: t,
      clips: verses.map((v, i) => {
        const words = splitWords(v.arabic)
        return retimeWords(
          {
            surah,
            verse: v.verse,
            arabic: v.arabic,
            translation: v.translation,
            start: timings[i].start,
            end: timings[i].end,
            words,
            wordTimes: [],
          },
          get().envelope,
        )
      }),
    })
    get().resync()
  },

  async setLang(lang) {
    set({ lang })
    const { surah, from, to, clips } = get()
    const verses = await loadVerseRange(surah, from, to, lang)
    set({
      clips: clips.map((c, i) => ({ ...c, translation: verses[i]?.translation ?? '' })),
    })
  },

  setFormat(format) {
    set({ format })
  },

  async loadAudio(file) {
    set({ audioLoading: true, audioError: null })
    try {
      const buffer = await decodeAudioFile(file)
      const envelope = buildEnvelope(buffer)
      const previous = get().audioUrl
      if (previous) URL.revokeObjectURL(previous)
      set({
        audioName: file.name,
        audioUrl: URL.createObjectURL(file),
        audioBuffer: buffer,
        envelope,
        audioLoading: false,
      })
      get().resync()
    } catch {
      set({
        audioLoading: false,
        audioError:
          'Diese Audiodatei konnte nicht gelesen werden. Am sichersten sind MP3, M4A oder WAV.',
      })
    }
  },

  clearAudio() {
    const url = get().audioUrl
    if (url) URL.revokeObjectURL(url)
    set({ audioName: null, audioUrl: null, audioBuffer: null, envelope: null })
    const clips = get().clips
    const timings = placeholderTimings(clips.length)
    set({ clips: clips.map((c, i) => retimeWords({ ...c, ...timings[i] }, null)) })
  },

  /** Verse automatisch neu auf das Audio verteilen. */
  resync() {
    const { envelope, clips } = get()
    if (!envelope || clips.length === 0) return
    const segments = autoSegment(envelope, clips.length)
    set({
      clips: clips.map((c, i) =>
        retimeWords({ ...c, start: segments[i].start, end: segments[i].end }, envelope),
      ),
    })
  },

  /**
   * Verschiebt die Grenze zwischen Vers `index` und `index + 1`.
   * Index 0 ist der Anfang des ersten Verses, der letzte Index das Ende.
   */
  setBoundary(index, time) {
    const clips = [...get().clips]
    if (clips.length === 0) return
    const env = get().envelope
    const min = 0.15
    if (index === 0) {
      clips[0] = retimeWords({ ...clips[0], start: Math.min(time, clips[0].end - min) }, env)
    } else if (index === clips.length) {
      const last = clips.length - 1
      clips[last] = retimeWords(
        { ...clips[last], end: Math.max(time, clips[last].start + min) },
        env,
      )
    } else {
      const before = clips[index - 1]
      const after = clips[index]
      const t = Math.min(Math.max(time, before.start + min), after.end - min)
      clips[index - 1] = retimeWords({ ...before, end: t }, env)
      clips[index] = retimeWords({ ...after, start: t }, env)
    }
    set({ clips })
  },

  /** Von Hand gesetzte Wortzeiten übernehmen (Feinschnitt oder Tippen im Takt). */
  setWordTimes(clipIndex, times) {
    const clips = [...get().clips]
    const clip = clips[clipIndex]
    if (!clip) return
    const sorted = [...times].sort((a, b) => a - b)
    sorted[0] = clip.start
    sorted[sorted.length - 1] = clip.end
    clips[clipIndex] = { ...clip, wordTimes: sorted }
    set({ clips })
  },

  /** Wortzeiten eines Verses neu berechnen lassen. */
  resyncWords(clipIndex) {
    const clips = [...get().clips]
    const clip = clips[clipIndex]
    if (!clip) return
    clips[clipIndex] = retimeWords(clip, get().envelope)
    set({ clips })
  },

  setBackground(background) {
    const old = get().background
    if ((old.kind === 'image' || old.kind === 'video') && old.url !== (background as any).url) {
      URL.revokeObjectURL(old.url)
    }
    set({ background })
  },

  patchStyle(patch) {
    set({ style: { ...get().style, ...patch } })
  },

  resetStyle() {
    set({ style: { ...DEFAULT_STYLE } })
  },
}))

export function formatSize(format: FormatId) {
  return FORMATS[format]
}

/**
 * Zeitfenster, das exportiert wird: vom ersten bis zum letzten Vers,
 * mit etwas Vor- und Nachlauf zum Ein- und Ausblenden.
 */
export function exportRange(clips: VerseClip[]): { start: number; end: number } {
  if (clips.length === 0) return { start: 0, end: 1 }
  return {
    start: Math.max(0, clips[0].start - PREROLL),
    end: clips[clips.length - 1].end + TAIL,
  }
}
