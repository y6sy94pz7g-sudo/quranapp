/**
 * Video-Export.
 *
 * Jedes Bild wird einzeln gezeichnet (mit demselben Renderer wie die Vorschau)
 * und direkt in eine MP4-Datei kodiert — über WebCodecs, also ohne Server und
 * ohne Wartezeit im Netz. Läuft ein Browser ohne MP4-Kodierer, weichen wir
 * automatisch auf WebM aus.
 */
import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  VideoSampleSink,
  WebMOutputFormat,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  type AudioCodec,
  type VideoCodec,
} from 'mediabunny'
import { renderFrame, type Scene } from './render'

/** Liefert für einen Zeitpunkt das passende Hintergrundbild. */
export interface FrameProvider {
  width: number
  height: number
  frameAt(time: number): Promise<CanvasImageSource | null>
  close(): void
}

export interface ExportOptions {
  width: number
  height: number
  fps: number
  /** Zeitfenster im Audio, das exportiert wird. */
  start: number
  end: number
  scene: Omit<Scene, 'background'>
  background:
    | { kind: 'gradient'; preset: string }
    | { kind: 'media'; provider: FrameProvider }
  audio: AudioBuffer | null
  onProgress?: (ratio: number, label: string) => void
  signal?: AbortSignal
}

export interface ExportResult {
  blob: Blob
  extension: 'mp4' | 'webm'
}

interface Recipe {
  format: Mp4OutputFormat | WebMOutputFormat
  extension: 'mp4' | 'webm'
  video: VideoCodec
  audio: AudioCodec | null
}

/** Sucht den besten Container/Codec, den dieser Browser wirklich kodieren kann. */
async function pickRecipe(width: number, height: number, withAudio: boolean): Promise<Recipe> {
  const candidates: {
    format: () => Mp4OutputFormat | WebMOutputFormat
    extension: 'mp4' | 'webm'
    video: VideoCodec[]
    audio: AudioCodec[]
  }[] = [
    {
      format: () => new Mp4OutputFormat(),
      extension: 'mp4',
      video: ['avc', 'av1', 'vp9'],
      audio: ['aac', 'opus'],
    },
    {
      format: () => new WebMOutputFormat(),
      extension: 'webm',
      video: ['vp9', 'vp8', 'av1'],
      audio: ['opus', 'vorbis'],
    },
  ]

  for (const c of candidates) {
    const video = await getFirstEncodableVideoCodec(c.video, { width, height })
    if (!video) continue
    let audio: AudioCodec | null = null
    if (withAudio) {
      audio = await getFirstEncodableAudioCodec(c.audio, { numberOfChannels: 2, sampleRate: 48000 })
      if (!audio) continue
    }
    return { format: c.format(), extension: c.extension, video, audio }
  }
  throw new Error(
    'Dieser Browser kann keine Videos kodieren. Bitte Chrome, Edge oder einen aktuellen Safari verwenden.',
  )
}

/** Schneidet den benötigten Teil aus dem Audio heraus. */
function sliceAudio(buffer: AudioBuffer, start: number, end: number): AudioBuffer {
  const rate = buffer.sampleRate
  const from = Math.max(0, Math.floor(start * rate))
  const to = Math.min(buffer.length, Math.ceil(end * rate))
  const length = Math.max(1, to - from)
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
  const out = ctx.createBuffer(buffer.numberOfChannels, length, rate)
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    out.copyToChannel(buffer.getChannelData(c).subarray(from, to), c)
  }
  void ctx.close()
  return out
}

export async function exportVideo(options: ExportOptions): Promise<ExportResult> {
  const { width, height, fps, start, end, scene, background, audio, onProgress, signal } = options
  const duration = Math.max(0.1, end - start)
  const totalFrames = Math.max(1, Math.round(duration * fps))

  const recipe = await pickRecipe(width, height, Boolean(audio))
  const target = new BufferTarget()
  const output = new Output({ format: recipe.format, target })

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas konnte nicht erstellt werden.')

  const videoSource = new CanvasSource(canvas, {
    codec: recipe.video,
    bitrate: QUALITY_HIGH,
  })
  output.addVideoTrack(videoSource, { frameRate: fps })

  let audioSource: AudioBufferSource | null = null
  if (audio && recipe.audio) {
    audioSource = new AudioBufferSource({ codec: recipe.audio, bitrate: 192_000 })
    output.addAudioTrack(audioSource)
  }

  await output.start()

  try {
    if (audioSource && audio) {
      onProgress?.(0, 'Ton wird vorbereitet')
      await audioSource.add(sliceAudio(audio, start, end))
      audioSource.close()
    }

    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError')
      const local = i / fps
      const time = start + local

      let bg: Scene['background']
      if (background.kind === 'gradient') {
        bg = { kind: 'gradient', preset: background.preset }
      } else {
        const image = await background.provider.frameAt(time)
        bg = image
          ? {
              kind: 'media',
              element: image,
              width: background.provider.width,
              height: background.provider.height,
            }
          : { kind: 'gradient', preset: 'black' }
      }

      renderFrame(ctx, width, height, { ...scene, background: bg }, time)
      await videoSource.add(local, 1 / fps)
      onProgress?.((i + 1) / totalFrames, `Bild ${i + 1} von ${totalFrames}`)
    }

    videoSource.close()
    onProgress?.(1, 'Datei wird geschrieben')
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  }

  const buffer = target.buffer
  if (!buffer) throw new Error('Export fehlgeschlagen: keine Daten erzeugt.')
  return {
    blob: new Blob([buffer], { type: recipe.extension === 'mp4' ? 'video/mp4' : 'video/webm' }),
    extension: recipe.extension,
  }
}

/**
 * Hintergrundbild aus einer Bilddatei — liefert für jeden Zeitpunkt dasselbe Bild.
 */
export function imageProvider(image: HTMLImageElement): FrameProvider {
  return {
    width: image.naturalWidth,
    height: image.naturalHeight,
    frameAt: async () => image,
    close: () => {},
  }
}

/**
 * Hintergrundbilder aus einer Videodatei.
 * Das Video wird dekodiert (nicht abgespielt), damit jedes Bild exakt sitzt.
 * Ist das Video kürzer als die Rezitation, läuft es in einer Schleife weiter.
 */
export async function videoProvider(file: File | Blob): Promise<FrameProvider> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('In dieser Datei wurde keine Bildspur gefunden.')
  const duration = await track.computeDuration()
  const sink = new VideoSampleSink(track)

  let current: { time: number; sample: Awaited<ReturnType<VideoSampleSink['getSample']>> } | null =
    null

  return {
    width: track.displayWidth,
    height: track.displayHeight,
    async frameAt(time: number) {
      const looped = duration > 0 ? time % duration : 0
      if (current && Math.abs(current.time - looped) < 1e-4) {
        return current.sample?.toCanvasImageSource() ?? null
      }
      current?.sample?.close()
      const sample = await sink.getSample(looped)
      current = { time: looped, sample }
      return sample?.toCanvasImageSource() ?? null
    },
    close() {
      current?.sample?.close()
      current = null
    },
  }
}
