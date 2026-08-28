/**
 * Zeitleiste: Wellenform des Audios, darüber die Versgrenzen.
 * Grenzen lassen sich mit der Maus oder dem Finger verschieben.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { usePlayer } from '../lib/player'

const HANDLE_HIT_PX = 14

export function Timeline() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const { envelope, clips, setBoundary } = useApp()
  const { time, seek } = usePlayer()
  const [dragging, setDragging] = useState<number | null>(null)
  const [width, setWidth] = useState(600)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  const duration = envelope?.duration ?? (clips.at(-1)?.end ?? 10)

  const boundaries = useMemo(
    () => (clips.length ? [clips[0].start, ...clips.map((c) => c.end)] : []),
    [clips],
  )

  const toTime = useCallback(
    (clientX: number) => {
      const rect = canvasRef.current!.getBoundingClientRect()
      const ratio = (clientX - rect.left) / rect.width
      return Math.min(Math.max(ratio, 0), 1) * duration
    },
    [duration],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const h = 140
    canvas.width = Math.max(1, Math.round(width * dpr))
    canvas.height = Math.round(h * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, h)

    const x = (t: number) => (t / duration) * width

    // Verse als abwechselnde Flächen
    clips.forEach((c, i) => {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(201,162,39,0.10)' : 'rgba(201,162,39,0.05)'
      ctx.fillRect(x(c.start), 0, x(c.end) - x(c.start), h)
    })

    // Wellenform
    if (envelope) {
      const mid = h * 0.55
      ctx.fillStyle = 'rgba(233,236,242,0.55)'
      const step = Math.max(1, Math.floor(envelope.peaks.length / width))
      for (let px = 0; px < width; px++) {
        const from = Math.floor((px / width) * envelope.peaks.length)
        let peak = 0
        for (let k = from; k < from + step && k < envelope.peaks.length; k++) {
          if (envelope.peaks[k] > peak) peak = envelope.peaks[k]
        }
        const bar = Math.max(1, peak * h * 0.42)
        ctx.fillRect(px, mid - bar / 2, 1, bar)
      }
    } else {
      ctx.fillStyle = 'rgba(233,236,242,0.18)'
      ctx.fillRect(0, h * 0.54, width, 2)
    }

    // Versnummern
    ctx.font = '11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(233,236,242,0.75)'
    clips.forEach((c) => {
      const cx = (x(c.start) + x(c.end)) / 2
      ctx.fillText(`Vers ${c.verse}`, cx, h - 8)
    })

    // Grenzen
    boundaries.forEach((t) => {
      ctx.strokeStyle = '#c9a227'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x(t), 0)
      ctx.lineTo(x(t), h - 20)
      ctx.stroke()
      ctx.fillStyle = '#c9a227'
      ctx.beginPath()
      ctx.arc(x(t), 8, 5, 0, Math.PI * 2)
      ctx.fill()
    })

    // Abspielkopf
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(x(time), 0)
    ctx.lineTo(x(time), h)
    ctx.stroke()
  }, [width, duration, clips, envelope, time, boundaries])

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const t = toTime(e.clientX)
    const pxPerSecond = width / duration
    let nearest = -1
    let best = HANDLE_HIT_PX
    boundaries.forEach((b, i) => {
      const dist = Math.abs(b - t) * pxPerSecond
      if (dist < best) {
        best = dist
        nearest = i
      }
    })
    if (nearest >= 0) {
      setDragging(nearest)
      e.currentTarget.setPointerCapture(e.pointerId)
    } else {
      seek(t)
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragging === null) return
    setBoundary(dragging, toTime(e.clientX))
  }

  const onPointerUp = () => setDragging(null)

  return (
    <div ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="timeline"
        style={{ height: 140, cursor: dragging !== null ? 'grabbing' : 'pointer' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <p className="muted" style={{ marginTop: 8 }}>
        Goldene Linien = Versgrenzen. Zum Korrigieren einfach verschieben. Klick auf die Wellenform
        springt an diese Stelle.
      </p>
    </div>
  )
}
