/**
 * Audio einlesen und automatisch in Verse zerlegen.
 *
 * Die Idee: Ein Rezitator macht zwischen zwei Versen eine Pause zum Atmen.
 * Wir suchen also alle Stillen im Audio, nehmen davon die (Anzahl Verse − 1)
 * längsten und schneiden dort. So kommen immer exakt so viele Abschnitte
 * heraus, wie Verse ausgewählt wurden — auch wenn der Rezitator innerhalb
 * eines Verses kurz Luft holt. Nachkorrigieren kann der Nutzer dann von Hand.
 */

export interface Segment {
  start: number
  end: number
}

/** Hüllkurve des Audios: Lautstärke pro Zeitfenster, in Dezibel. */
export interface Envelope {
  /** dB-Werte, einer pro Fenster. */
  db: Float32Array
  /** Dauer eines Fensters in Sekunden. */
  hop: number
  duration: number
  /** Für die Wellenform-Anzeige: Spitzenwert je Fenster, 0–1. */
  peaks: Float32Array
}

const HOP_SECONDS = 0.02

export async function decodeAudioFile(file: File | Blob): Promise<AudioBuffer> {
  const bytes = await file.arrayBuffer()
  // Eigener Kontext, damit das Dekodieren nicht von der Wiedergabe abhängt.
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
  try {
    return await ctx.decodeAudioData(bytes)
  } finally {
    void ctx.close()
  }
}

export function buildEnvelope(buffer: AudioBuffer): Envelope {
  const hopSamples = Math.max(1, Math.round(HOP_SECONDS * buffer.sampleRate))
  const frames = Math.floor(buffer.length / hopSamples)
  const db = new Float32Array(frames)
  const peaks = new Float32Array(frames)

  // Kanäle zusammenmischen, damit Stereo nicht doppelt zählt.
  const channels: Float32Array[] = []
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c))

  for (let i = 0; i < frames; i++) {
    const from = i * hopSamples
    const to = from + hopSamples
    let sum = 0
    let peak = 0
    for (let s = from; s < to; s++) {
      let v = 0
      for (const ch of channels) v += ch[s]
      v /= channels.length
      sum += v * v
      const a = Math.abs(v)
      if (a > peak) peak = a
    }
    const rms = Math.sqrt(sum / hopSamples)
    db[i] = 20 * Math.log10(Math.max(rms, 1e-7))
    peaks[i] = Math.min(1, peak)
  }

  return { db, hop: HOP_SECONDS, duration: buffer.duration, peaks }
}

function percentile(values: Float32Array, p: number): number {
  const sorted = Float32Array.from(values).sort()
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))
  return sorted[idx]
}

/** Alle Stillen im Audio, absteigend nach Länge ist Sache des Aufrufers. */
export function findSilences(env: Envelope, minSilence = 0.25): Segment[] {
  if (env.db.length === 0) return []
  const floor = percentile(env.db, 0.1)
  const loud = percentile(env.db, 0.95)
  // Schwelle zwischen Grundrauschen und Rezitation — robust gegen leise Aufnahmen.
  const threshold = Math.max(floor + 6, loud - 32)

  const silences: Segment[] = []
  let runStart = -1
  for (let i = 0; i < env.db.length; i++) {
    const quiet = env.db[i] < threshold
    if (quiet && runStart < 0) runStart = i
    if ((!quiet || i === env.db.length - 1) && runStart >= 0) {
      const start = runStart * env.hop
      const end = i * env.hop
      if (end - start >= minSilence) silences.push({ start, end })
      runStart = -1
    }
  }
  return silences
}

/**
 * Teilt das Audio in genau `count` Abschnitte.
 * Schnitt jeweils in der Mitte der längsten Pausen.
 */
export function autoSegment(env: Envelope, count: number, minSilence = 0.25): Segment[] {
  if (count <= 0) return []

  const silences = findSilences(env, minSilence)
  // Führende und abschließende Stille begrenzen den nutzbaren Bereich,
  // statt als Schnittstelle zu zählen.
  const first = silences[0]
  const last = silences[silences.length - 1]
  const audioStart = first && first.start <= 0.05 ? first.end : 0
  const audioEnd = last && last.end >= env.duration - 0.05 ? last.start : env.duration

  if (count === 1) return [{ start: audioStart, end: audioEnd }]

  const inner = silences.filter((s) => s.start > audioStart + 0.05 && s.end < audioEnd - 0.05)
  const cuts = inner
    .slice()
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .slice(0, count - 1)
    .map((s) => (s.start + s.end) / 2)
    .sort((a, b) => a - b)

  // Weniger Pausen als nötig: den Rest gleichmäßig aufteilen, damit
  // trotzdem für jeden Vers ein Abschnitt existiert.
  while (cuts.length < count - 1) {
    let widestAt = 0
    let widest = -1
    const bounds = [audioStart, ...cuts, audioEnd]
    for (let i = 0; i < bounds.length - 1; i++) {
      const w = bounds[i + 1] - bounds[i]
      if (w > widest) {
        widest = w
        widestAt = i
      }
    }
    cuts.push((bounds[widestAt] + bounds[widestAt + 1]) / 2)
    cuts.sort((a, b) => a - b)
  }

  const bounds = [audioStart, ...cuts, audioEnd]
  const out: Segment[] = []
  for (let i = 0; i < count; i++) out.push({ start: bounds[i], end: bounds[i + 1] })
  return out
}

/** AudioBuffer zu WAV (PCM 16 Bit) — Zwischenformat für den Video-Export. */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const channels = buffer.numberOfChannels
  const length = buffer.length * channels * 2
  const out = new ArrayBuffer(44 + length)
  const view = new DataView(out)
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  write(0, 'RIFF')
  view.setUint32(4, 36 + length, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  write(36, 'data')
  view.setUint32(40, length, true)

  let offset = 44
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c))
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]))
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      offset += 2
    }
  }
  return new Blob([out], { type: 'audio/wav' })
}
