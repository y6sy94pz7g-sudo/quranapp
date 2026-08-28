/** Export: rendert Bild für Bild und legt eine fertige Videodatei ab. */
import { useRef, useState } from 'react'
import { FORMATS } from '../types'
import { exportRange, useApp } from '../store'
import { usePlayer } from '../lib/player'
import { exportVideo, imageProvider, videoProvider, type FrameProvider } from '../lib/export'

const FPS_OPTIONS = [24, 30, 60]

export function ExportPanel() {
  const { clips, style, background, format, lang, surahs, surah, audioBuffer } = useApp()
  const [fps, setFps] = useState(30)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ url: string; name: string } | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const meta = surahs.find((s) => s.id === surah)
  const size = FORMATS[format]
  const range = exportRange(clips)
  const duration = range.end - range.start

  async function buildProvider(): Promise<FrameProvider | null> {
    if (background.kind === 'gradient') return null
    if (background.kind === 'image') {
      const img = new Image()
      img.src = background.url
      await img.decode()
      return imageProvider(img)
    }
    const blob = await fetch(background.url).then((r) => r.blob())
    return videoProvider(blob)
  }

  async function run() {
    if (clips.length === 0) return
    usePlayer.getState().pause()
    setBusy(true)
    setError(null)
    setResult(null)
    setProgress(0)
    setStatus('Wird vorbereitet …')
    const controller = new AbortController()
    abortRef.current = controller
    let provider: FrameProvider | null = null

    try {
      provider = await buildProvider()
      const { blob, extension } = await exportVideo({
        width: size.width,
        height: size.height,
        fps,
        start: range.start,
        end: range.end,
        audio: audioBuffer,
        scene: {
          clips,
          style,
          surahLabel: meta ? `${meta.transliteration} · ${meta.id}` : '',
          showTranslation: lang !== 'none',
        },
        background: provider
          ? { kind: 'media', provider }
          : {
              kind: 'gradient',
              preset: background.kind === 'gradient' ? background.preset : 'night',
            },
        onProgress: (ratio, label) => {
          setProgress(ratio)
          setStatus(label)
        },
        signal: controller.signal,
      })
      const first = clips[0]
      const last = clips[clips.length - 1]
      const name = `${meta?.transliteration ?? 'Sure'}-${surah}-${first.verse}${
        last.verse !== first.verse ? `-${last.verse}` : ''
      }.${extension}`
      setResult({ url: URL.createObjectURL(blob), name })
      setStatus(`Fertig · ${(blob.size / 1024 / 1024).toFixed(1)} MB`)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setStatus('Abgebrochen')
      else setError(e instanceof Error ? e.message : 'Der Export ist fehlgeschlagen.')
    } finally {
      provider?.close()
      abortRef.current = null
      setBusy(false)
    }
  }

  return (
    <div className="step">
      <div className="step-head">
        <span className="step-number">4</span>
        <h2>Video exportieren</h2>
        <span className="hint">
          {size.width}×{size.height} · {duration.toFixed(1)} s
        </span>
      </div>

      <div className="field">
        <label>Bilder pro Sekunde</label>
        <div className="row">
          {FPS_OPTIONS.map((f) => (
            <button
              key={f}
              className="chip"
              aria-pressed={fps === f}
              onClick={() => setFps(f)}
              disabled={busy}
            >
              {f} fps
            </button>
          ))}
          <span className="muted">30 fps ist der übliche Wert für TikTok und Reels.</span>
        </div>
      </div>

      <div className="row">
        <button className="primary" onClick={run} disabled={busy || clips.length === 0}>
          {busy ? 'Wird erstellt …' : 'Video erstellen'}
        </button>
        {busy && (
          <button className="ghost" onClick={() => abortRef.current?.abort()}>
            Abbrechen
          </button>
        )}
        {result && (
          <a href={result.url} download={result.name}>
            <button className="primary">Herunterladen</button>
          </a>
        )}
      </div>

      {(busy || status) && (
        <>
          <div className="progress">
            <div style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="muted" style={{ marginTop: 6 }}>
            {status}
          </p>
        </>
      )}

      {!audioBuffer && (
        <p className="muted" style={{ marginTop: 8 }}>
          Ohne Audio wird ein stummes Video mit gleichmäßigen Verszeiten erzeugt.
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
