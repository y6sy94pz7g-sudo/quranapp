/** Live-Vorschau: zeichnet mit demselben Renderer, den auch der Export benutzt. */
import { useEffect, useRef } from 'react'
import { FORMATS } from '../types'
import { useApp } from '../store'
import { usePlayer, formatTime } from '../lib/player'
import { renderFrame, type Scene } from '../lib/render'
import { useBackground } from './useBackground'

export function Preview() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { clips, style, background, format, lang, surahs, surah } = useApp()
  const bg = useBackground(background)
  const { time, playing, range, toggle, seek } = usePlayer()

  const size = FORMATS[format]
  const meta = surahs.find((s) => s.id === surah)
  const label = meta ? `${meta.transliteration} · ${meta.id}` : ''

  // Video im Hintergrund folgt der Wiedergabe.
  useEffect(() => {
    if (!bg?.isVideo) return
    const video = bg.element as HTMLVideoElement
    if (playing) {
      if (video.paused) void video.play().catch(() => {})
    } else {
      video.pause()
      const dur = video.duration
      if (Number.isFinite(dur) && dur > 0) video.currentTime = time % dur
    }
  }, [bg, playing, time])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    let raf = 0
    const draw = () => {
      const scene: Scene = {
        clips,
        style,
        surahLabel: label,
        showTranslation: lang !== 'none',
        background: bg
          ? { kind: 'media', element: bg.element, width: bg.width, height: bg.height }
          : {
              kind: 'gradient',
              preset: background.kind === 'gradient' ? background.preset : 'night',
            },
      }
      renderFrame(ctx, canvas.width, canvas.height, scene, usePlayer.getState().time)
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [clips, style, background, bg, label, lang])

  // Vorschau in halber Auflösung rendern — das reicht fürs Auge und bleibt flüssig.
  const previewWidth = Math.round(size.width / 2)
  const previewHeight = Math.round(size.height / 2)

  return (
    <div>
      <div className="preview-frame" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
        <canvas ref={canvasRef} width={previewWidth} height={previewHeight} />
      </div>

      <div className="transport">
        <button onClick={toggle} aria-label={playing ? 'Pause' : 'Abspielen'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <input
          type="range"
          min={range.start}
          max={range.end}
          step={0.01}
          value={Math.min(Math.max(time, range.start), range.end)}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <span className="time">
          {formatTime(time - range.start)} / {formatTime(range.end - range.start)}
        </span>
      </div>
    </div>
  )
}
