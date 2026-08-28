/** Schritt 3: Hintergrund, Schrift, Effekte. */
import { useRef } from 'react'
import { useApp } from '../../store'
import { GRADIENTS } from '../../lib/render'
import type { AnimationId, HighlightId } from '../../types'

const HIGHLIGHTS: { id: HighlightId; label: string; hint: string }[] = [
  { id: 'glow', label: 'Wort leuchtet mit', hint: 'Das rezitierte Wort leuchtet, der Rest tritt zurück.' },
  { id: 'reveal', label: 'Wort für Wort aufdecken', hint: 'Der Vers baut sich mit der Rezitation auf.' },
  { id: 'off', label: 'Ganzer Vers', hint: 'Der ganze Vers steht gleichmäßig im Bild.' },
]

const ANIMATIONS: { id: AnimationId; label: string }[] = [
  { id: 'fade', label: 'Sanft einblenden' },
  { id: 'rise', label: 'Von unten aufsteigen' },
  { id: 'blur', label: 'Aus der Unschärfe' },
  { id: 'none', label: 'Ohne Effekt' },
]

function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
}) {
  return (
    <div className="field">
      <label>
        {label} <span style={{ float: 'right' }}>{format ? format(value) : value.toFixed(2)}</span>
      </label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}

export function StyleStep() {
  const { background, setBackground, style, patchStyle, resetStyle } = useApp()
  const fileRef = useRef<HTMLInputElement>(null)

  const pickFile = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    setBackground(
      file.type.startsWith('video')
        ? { kind: 'video', url, name: file.name }
        : { kind: 'image', url, name: file.name },
    )
  }

  return (
    <div className="step">
      <div className="step-head">
        <span className="step-number">3</span>
        <h2>Aussehen</h2>
        <button className="ghost chip" onClick={resetStyle}>
          Zurücksetzen
        </button>
      </div>

      <div className="field">
        <label>Hintergrund</label>
        <div className="swatches">
          {GRADIENTS.map((g) => (
            <button
              key={g.id}
              className="swatch"
              title={g.label}
              aria-pressed={background.kind === 'gradient' && background.preset === g.id}
              style={{
                background: `linear-gradient(160deg, ${g.stops[0]}, ${g.stops[1]}, ${g.stops[2]})`,
              }}
              onClick={() => setBackground({ kind: 'gradient', preset: g.id })}
            />
          ))}
          <button className="swatch" title="Eigene Datei" onClick={() => fileRef.current?.click()}>
            +
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={(e) => pickFile(e.target.files)}
        />
        {background.kind !== 'gradient' && (
          <p className="muted" style={{ marginTop: 8 }}>
            {background.kind === 'video' ? 'Video' : 'Bild'}: {background.name}
          </p>
        )}
      </div>

      <div className="field">
        <label>Wort-Hervorhebung</label>
        <div className="row">
          {HIGHLIGHTS.map((h) => (
            <button
              key={h.id}
              className="chip"
              aria-pressed={style.highlight === h.id}
              onClick={() => patchStyle({ highlight: h.id })}
            >
              {h.label}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 6 }}>
          {HIGHLIGHTS.find((h) => h.id === style.highlight)?.hint}
        </p>
      </div>

      {style.highlight !== 'off' && (
        <div className="grid-2">
          <div className="field">
            <label>Farbe des aktiven Wortes</label>
            <input
              type="color"
              value={style.highlightColor}
              onChange={(e) => patchStyle({ highlightColor: e.target.value })}
            />
          </div>
          {style.highlight === 'glow' && (
            <Slider
              label="Übrige Wörter"
              min={0.15}
              max={1}
              value={style.dimOpacity}
              onChange={(v) => patchStyle({ dimOpacity: v })}
              format={(v) => `${Math.round(v * 100)} %`}
            />
          )}
        </div>
      )}

      <div className="field">
        <label>Animation</label>
        <div className="row">
          {ANIMATIONS.map((a) => (
            <button
              key={a.id}
              className="chip"
              aria-pressed={style.animation === a.id}
              onClick={() => patchStyle({ animation: a.id })}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <Slider
        label="Schriftgröße Arabisch"
        min={0.05}
        max={0.16}
        value={style.arabicSize}
        onChange={(v) => patchStyle({ arabicSize: v })}
        format={(v) => `${Math.round(v * 1000)}`}
      />
      <Slider
        label="Größe der Übersetzung"
        min={0.25}
        max={0.7}
        value={style.translationScale}
        onChange={(v) => patchStyle({ translationScale: v })}
        format={(v) => `${Math.round(v * 100)} %`}
      />
      <Slider
        label="Textposition"
        min={0}
        max={1}
        value={style.verticalAlign}
        onChange={(v) => patchStyle({ verticalAlign: v })}
        format={(v) => (v < 0.4 ? 'oben' : v > 0.6 ? 'unten' : 'Mitte')}
      />
      <Slider
        label="Übergang"
        min={0.1}
        max={1.5}
        value={style.fadeDuration}
        onChange={(v) => patchStyle({ fadeDuration: v })}
        format={(v) => `${v.toFixed(2)} s`}
      />

      <div className="grid-2">
        <div className="field">
          <label>Farbe Arabisch</label>
          <input
            type="color"
            value={style.arabicColor}
            onChange={(e) => patchStyle({ arabicColor: e.target.value })}
          />
        </div>
        <div className="field">
          <label>Farbe Übersetzung</label>
          <input
            type="color"
            value={style.translationColor}
            onChange={(e) => patchStyle({ translationColor: e.target.value })}
          />
        </div>
      </div>

      <Slider
        label="Hintergrund abdunkeln"
        min={0}
        max={0.85}
        value={style.darken}
        onChange={(v) => patchStyle({ darken: v })}
        format={(v) => `${Math.round(v * 100)} %`}
      />
      <Slider
        label="Hintergrund weichzeichnen"
        min={0}
        max={40}
        step={1}
        value={style.blur}
        onChange={(v) => patchStyle({ blur: v })}
        format={(v) => `${v} px`}
      />
      <Slider
        label="Dunkle Ecken"
        min={0}
        max={0.8}
        value={style.vignette}
        onChange={(v) => patchStyle({ vignette: v })}
        format={(v) => `${Math.round(v * 100)} %`}
      />
      <Slider
        label="Textschatten"
        min={0}
        max={1}
        value={style.shadow}
        onChange={(v) => patchStyle({ shadow: v })}
        format={(v) => `${Math.round(v * 100)} %`}
      />

      <div className="field">
        <label>
          <input
            type="checkbox"
            style={{ width: 'auto', marginRight: 8 }}
            checked={style.showSurahLabel}
            onChange={(e) => patchStyle({ showSurahLabel: e.target.checked })}
          />
          Surenname oben einblenden
        </label>
      </div>

      <div className="field">
        <label>Eigener Schriftzug unten (optional)</label>
        <input
          type="text"
          placeholder="z. B. @deinkanal"
          value={style.watermark}
          onChange={(e) => patchStyle({ watermark: e.target.value })}
        />
      </div>
    </div>
  )
}
