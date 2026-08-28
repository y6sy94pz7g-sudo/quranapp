/** Schritt 2: Rezitation hochladen, automatisch zerlegen, Grenzen korrigieren. */
import { useRef, useState } from 'react'
import { useApp } from '../../store'
import { usePlayer, formatTime } from '../../lib/player'
import { Timeline } from '../Timeline'
import { WordEditor } from '../WordEditor'

export function AudioStep() {
  const { audioName, audioLoading, audioError, clips, loadAudio, clearAudio, resync } = useApp()
  const { time, seek } = usePlayer()
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  const pick = (files: FileList | null) => {
    const file = files?.[0]
    if (file) void loadAudio(file)
  }

  return (
    <div className="step">
      <div className="step-head">
        <span className="step-number">2</span>
        <h2>Rezitation</h2>
        {audioName && <span className="hint">{audioName}</span>}
      </div>

      {!audioName && (
        <div
          className={`dropzone${over ? ' over' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            pick(e.dataTransfer.files)
          }}
        >
          {audioLoading ? (
            'Audio wird ausgewertet …'
          ) : (
            <>
              <strong>Audiodatei hierher ziehen</strong>
              <br />
              oder klicken zum Auswählen — MP3, M4A, WAV, OGG
            </>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => pick(e.target.files)}
      />

      {audioError && <p className="error">{audioError}</p>}

      {audioName && (
        <>
          <div className="row" style={{ marginBottom: 12 }}>
            <button onClick={resync}>Verse neu verteilen</button>
            <button className="ghost" onClick={() => inputRef.current?.click()}>
              Andere Datei
            </button>
            <button className="ghost" onClick={clearAudio}>
              Entfernen
            </button>
          </div>
          <Timeline />
          <WordEditor />
        </>
      )}

      {clips.length > 0 && (
        <div className="verse-list">
          {clips.map((c) => {
            const active = time >= c.start && time < c.end
            return (
              <div
                key={c.verse}
                className={`verse-row${active ? ' active' : ''}`}
                onClick={() => seek(c.start + 0.01)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && seek(c.start + 0.01)}
              >
                <span className="muted">{c.verse}</span>
                <span className="ar">{c.arabic}</span>
                <span className="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatTime(c.start)}–{formatTime(c.end)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
