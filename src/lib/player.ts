/**
 * Wiedergabe für die Vorschau.
 *
 * Liegt eine Audiodatei vor, gibt sie den Takt vor; ohne Audio läuft eine
 * virtuelle Uhr, damit man Stil und Animation trotzdem beurteilen kann.
 */
import { create } from 'zustand'

interface PlayerState {
  time: number
  playing: boolean
  duration: number
  /** Zeitfenster, in dem die Vorschau läuft. */
  range: { start: number; end: number }
  setSource: (url: string | null) => void
  setRange: (start: number, end: number) => void
  play: () => void
  pause: () => void
  toggle: () => void
  seek: (time: number) => void
}

let audio: HTMLAudioElement | null = null
let rafId = 0
let virtualStart = 0
let virtualBase = 0

function getAudio(): HTMLAudioElement {
  audio ??= new Audio()
  return audio
}

export const usePlayer = create<PlayerState>((set, get) => {
  const tick = () => {
    const { playing, range } = get()
    if (!playing) return
    const el = audio
    let time: number
    if (el && el.src) {
      time = el.currentTime
    } else {
      time = virtualBase + (performance.now() - virtualStart) / 1000
    }
    if (time >= range.end) {
      get().pause()
      set({ time: range.end })
      return
    }
    set({ time })
    rafId = requestAnimationFrame(tick)
  }

  return {
    time: 0,
    playing: false,
    duration: 0,
    range: { start: 0, end: 10 },

    setSource(url) {
      const el = getAudio()
      get().pause()
      if (url) {
        el.src = url
        el.load()
        el.onloadedmetadata = () => set({ duration: el.duration })
      } else {
        el.removeAttribute('src')
        el.load()
        set({ duration: 0 })
      }
      set({ time: get().range.start })
    },

    setRange(start, end) {
      set({ range: { start, end: Math.max(start + 0.2, end) } })
      if (get().time < start || get().time > end) get().seek(start)
    },

    play() {
      const { range, time } = get()
      const from = time >= range.end - 0.05 ? range.start : time
      const el = audio
      if (el && el.src) {
        el.currentTime = from
        void el.play().catch(() => {})
      } else {
        virtualStart = performance.now()
        virtualBase = from
      }
      set({ playing: true, time: from })
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(tick)
    },

    pause() {
      cancelAnimationFrame(rafId)
      audio?.pause()
      set({ playing: false })
    },

    toggle() {
      get().playing ? get().pause() : get().play()
    },

    seek(time) {
      const { range, playing } = get()
      const t = Math.min(Math.max(time, range.start), range.end)
      const el = audio
      if (el && el.src) el.currentTime = t
      virtualStart = performance.now()
      virtualBase = t
      set({ time: t })
      if (playing && el && el.src) void el.play().catch(() => {})
    },
  }
})

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '0:00'
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  const rest = s - m * 60
  return `${m}:${rest.toFixed(1).padStart(4, '0')}`
}
