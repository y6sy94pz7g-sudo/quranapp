/** Schritt 1: Sure, Verse, Übersetzung und Format wählen. */
import { FORMATS, type FormatId, type TransLang } from '../../types'
import { useApp } from '../../store'

const LANGS: { id: TransLang; label: string }[] = [
  { id: 'de', label: 'Deutsch' },
  { id: 'en', label: 'English' },
  { id: 'none', label: 'Ohne Übersetzung' },
]

export function SelectStep() {
  const { surahs, surah, from, to, lang, format, setSelection, setLang, setFormat, surahsError } =
    useApp()
  const meta = surahs.find((s) => s.id === surah)
  const max = meta?.verses ?? 1

  return (
    <div className="step">
      <div className="step-head">
        <span className="step-number">1</span>
        <h2>Sure und Verse</h2>
        {meta && (
          <span className="hint">
            {meta.type === 'meccan' ? 'mekkanisch' : 'medinensisch'} · {meta.verses} Verse
          </span>
        )}
      </div>

      {surahsError && <p className="error">{surahsError}</p>}

      <div className="field">
        <label>Sure</label>
        <select
          value={surah}
          onChange={(e) => {
            const id = Number(e.target.value)
            const s = surahs.find((x) => x.id === id)
            void setSelection(id, 1, Math.min(s?.verses ?? 1, 5))
          }}
        >
          {surahs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id}. {s.transliteration} — {s.name} ({s.verses})
            </option>
          ))}
        </select>
      </div>

      <div className="grid-2">
        <div className="field">
          <label>Von Vers</label>
          <input
            type="number"
            min={1}
            max={max}
            value={from}
            onChange={(e) => void setSelection(surah, Number(e.target.value), to)}
          />
        </div>
        <div className="field">
          <label>Bis Vers</label>
          <input
            type="number"
            min={from}
            max={max}
            value={to}
            onChange={(e) => void setSelection(surah, from, Number(e.target.value))}
          />
        </div>
      </div>

      <div className="field">
        <label>Übersetzung unter dem arabischen Text</label>
        <div className="row">
          {LANGS.map((l) => (
            <button
              key={l.id}
              className="chip"
              aria-pressed={lang === l.id}
              onClick={() => void setLang(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 6 }}>
          Deutsch: Bubenheim &amp; Elyas · Englisch: Saheeh International
        </p>
      </div>

      <div className="field">
        <label>Format</label>
        <div className="row">
          {(Object.keys(FORMATS) as FormatId[]).map((id) => (
            <button
              key={id}
              className="chip"
              aria-pressed={format === id}
              onClick={() => setFormat(id)}
            >
              {FORMATS[id].label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
