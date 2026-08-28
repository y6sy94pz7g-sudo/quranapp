/**
 * Feinschnitt der Wortzeiten für einen Vers.
 *
 * Die Wörter stehen in zeitlicher Reihenfolge (links = früher), damit die
 * Leiste wie eine Zeitachse zu lesen ist. Grenzen lassen sich ziehen, und
 * wem das zu fummelig ist, der tippt die Wörter einfach im Takt mit.
 */
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../store'
import { usePlayer } from '../lib/player'

export function WordEditor() {
  const { clips, setWordTimes, resyncWords } = useApp()
  const { time, seek, play, pause, playing } = usePlayer()
  const stripRef = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState(0)
  const [dragging, setDragging] = useState<number | null>(null)
  const [tapping, setTapping] = useState(false)
  const [taps, setTaps] = useState<number[]>([])

  // Ohne eigene Auswahl folgt der Feinschnitt dem Abspielkopf.
  useEffect(() => {
    if (dragging !== null || tapping) return
    const at = clips.findIndex((c) => time >= c.start && time < c.end)
    if (at >= 0) setSelected(at)
  }, [time, clips, dragging, tapping])

  const clip = clips[Math.min(selected, clips.length - 1)]
  if (!clip) return null

  const duration = Math.max(0.05, clip.end - clip.start)
  const ratio = (t: number) => ((t - clip.start) / duration) * 100

  const timeAt = (clientX: number) => {
    const rect = stripRef.current!.getBoundingClientRect()
    const r = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1)
    return clip.start + r * duration
  }

  const moveBoundary = (index: number, clientX: number) => {
    const times = [...clip.wordTimes]
    const min = duration / (clip.words.length * 8)
    times[index] = Math.min(
      Math.max(timeAt(clientX), times[index - 1] + min),
      times[index + 1] - min,
    )
    setWordTimes(selected, times)
  }

  /** Tippen im Takt: Wiedergabe ab Versanfang, pro Wort einmal tippen. */
  const startTapping = () => {
    setTaps([clip.start])
    setTapping(true)
    seek(clip.start)
    play()
  }

  const tap = () => {
    const next = [...taps, usePlayer.getState().time]
    if (next.length >= clip.words.length) {
      pause()
      setTapping(false)
      setWordTimes(selected, [...next, clip.end])
    } else {
      setTaps(next)
    }
  }

  const cancelTapping = () => {
    pause()
    setTapping(false)
    setTaps([])
  }

  return (
    <div className="word-editor">
      <div className="row" style={{ marginBottom: 10 }}>
        <label style={{ margin: 0 }}>Vers</label>
        <select
          style={{ width: 'auto' }}
          value={selected}
          onChange={(e) => setSelected(Number(e.target.value))}
        >
          {clips.map((c, i) => (
            <option key={c.verse} value={i}>
              Vers {c.verse}
            </option>
          ))}
        </select>
        <button onClick={() => resyncWords(selected)} disabled={tapping}>
          Neu berechnen
        </button>
        {tapping ? (
          <button className="ghost" onClick={cancelTapping}>
            Abbrechen
          </button>
        ) : (
          <button onClick={startTapping}>Im Takt tippen</button>
        )}
      </div>

      {tapping && (
        <div className="tap-area">
          <button className="primary tap-button" onClick={tap}>
            Wort {taps.length + 1} von {clip.words.length}
            <span>{clip.words[taps.length]}</span>
          </button>
          <p className="muted">
            Tippe genau dann, wenn das nächste Wort beginnt. {playing ? 'Läuft …' : 'Angehalten.'}
          </p>
        </div>
      )}

      <div className="word-strip" ref={stripRef}>
        {clip.words.map((word, i) => {
          const left = ratio(clip.wordTimes[i] ?? clip.start)
          const width = ratio(clip.wordTimes[i + 1] ?? clip.end) - left
          const active = time >= (clip.wordTimes[i] ?? 0) && time < (clip.wordTimes[i + 1] ?? 0)
          return (
            <div
              key={i}
              className={`word-block${active ? ' active' : ''}`}
              style={{ left: `${left}%`, width: `${width}%` }}
              onClick={() => seek((clip.wordTimes[i] ?? clip.start) + 0.01)}
              title={`${(clip.wordTimes[i] ?? 0).toFixed(2)} s`}
            >
              {word}
            </div>
          )
        })}

        {clip.words.slice(1).map((_, i) => (
          <div
            key={`h${i}`}
            className="word-handle"
            style={{ left: `${ratio(clip.wordTimes[i + 1] ?? clip.start)}%` }}
            onPointerDown={(e) => {
              setDragging(i + 1)
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => dragging !== null && moveBoundary(dragging, e.clientX)}
            onPointerUp={() => setDragging(null)}
            onPointerCancel={() => setDragging(null)}
          />
        ))}

        <div className="word-playhead" style={{ left: `${Math.min(100, Math.max(0, ratio(time)))}%` }} />
      </div>

      <p className="muted" style={{ marginTop: 8 }}>
        Links = früher. Breite eines Blocks = Dauer des Wortes. Grenzen zum Korrigieren ziehen.
      </p>
    </div>
  )
}
