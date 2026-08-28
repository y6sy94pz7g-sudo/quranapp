import { useEffect } from 'react'
import { exportRange, useApp } from './store'
import { usePlayer } from './lib/player'
import { Preview } from './ui/Preview'
import { SelectStep } from './ui/steps/SelectStep'
import { AudioStep } from './ui/steps/AudioStep'
import { StyleStep } from './ui/steps/StyleStep'
import { ExportPanel } from './ui/ExportPanel'

export default function App() {
  const init = useApp((s) => s.init)
  const clips = useApp((s) => s.clips)
  const audioUrl = useApp((s) => s.audioUrl)

  useEffect(() => {
    void init()
  }, [init])

  // Wiedergabe immer auf den gewählten Versbereich einstellen.
  useEffect(() => {
    const { start, end } = exportRange(clips)
    usePlayer.getState().setRange(start, end)
  }, [clips])

  useEffect(() => {
    usePlayer.getState().setSource(audioUrl)
  }, [audioUrl])

  return (
    <div className="app">
      <main>
        <header className="masthead">
          <h1>Quran Video Studio</h1>
          <p>Rezitation hochladen — fertiges Video herunterladen.</p>
        </header>
        <SelectStep />
        <AudioStep />
        <StyleStep />
        <ExportPanel />
        <p className="muted" style={{ marginTop: 24 }}>
          Arabischer Text: Uthmani (Hafs) · Deutsch: Bubenheim &amp; Elyas · Englisch: Saheeh
          International. Alles läuft direkt auf deinem Gerät — nichts wird hochgeladen.
        </p>
      </main>
      <aside className="preview-column">
        <Preview />
      </aside>
    </div>
  )
}
