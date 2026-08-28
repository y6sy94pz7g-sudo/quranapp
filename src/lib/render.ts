/**
 * Der Renderer — das Herz der App.
 *
 * Genau diese eine Funktion zeichnet sowohl die Vorschau als auch jedes
 * einzelne Bild des Exports. Dadurch sieht das fertige Video garantiert
 * exakt so aus wie die Vorschau.
 */
import type { AnimationId, Style, VerseClip } from '../types'
import { arabicNumber } from './quran'

export const ARABIC_FONT = '"Amiri Quran", "Scheherazade New", serif'
export const LATIN_FONT =
  '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

export interface GradientPreset {
  id: string
  label: string
  stops: [string, string, string]
}

export const GRADIENTS: GradientPreset[] = [
  { id: 'night', label: 'Nacht', stops: ['#0b1a2b', '#0a2a3d', '#02060c'] },
  { id: 'emerald', label: 'Smaragd', stops: ['#07231c', '#0d4033', '#02110d'] },
  { id: 'sand', label: 'Sand', stops: ['#2a1f14', '#4a3a24', '#120b06'] },
  { id: 'violet', label: 'Mitternacht', stops: ['#150c26', '#2a1747', '#070313'] },
  { id: 'black', label: 'Schwarz', stops: ['#000000', '#0a0a0a', '#000000'] },
]

/** Was gerade als Hintergrund gezeichnet werden soll. */
export type BackgroundSource =
  | { kind: 'gradient'; preset: string }
  | { kind: 'media'; element: CanvasImageSource; width: number; height: number }

export interface Scene {
  clips: VerseClip[]
  style: Style
  background: BackgroundSource
  surahLabel: string
  /** Zeigt die Basmala als eigenen Vorspann (nur wenn im Projekt aktiviert). */
  showTranslation: boolean
}

/** Vorlauf vor dem ersten und Nachlauf nach dem letzten Vers, in Sekunden. */
export const PREROLL = 0.6
export const TAIL = 0.9

/** Welcher Vers ist zur Zeit t sichtbar? */
export function clipAt(clips: VerseClip[], time: number): { clip: VerseClip; index: number } | null {
  for (let i = 0; i < clips.length; i++) {
    if (time >= clips[i].start && time < clips[i].end) return { clip: clips[i], index: i }
  }
  // Im Vor- bzw. Nachlauf den Randvers halten, damit kein leeres Bild entsteht.
  if (clips.length > 0) {
    if (time < clips[0].start) return { clip: clips[0], index: 0 }
    return { clip: clips[clips.length - 1], index: clips.length - 1 }
  }
  return null
}

/**
 * Ein-/Ausblendung: 0 = unsichtbar, 1 = voll da.
 * Der erste Vers blendet schon im Vorlauf ein, der letzte im Nachlauf aus —
 * so beginnt und endet das Video nie mit einem leeren Bild.
 */
function visibility(
  clip: VerseClip,
  index: number,
  last: number,
  time: number,
  fade: number,
): number {
  const from = index === 0 ? clip.start - PREROLL : clip.start
  const to = index === last ? clip.end + TAIL : clip.end
  const f = Math.max(0.01, Math.min(fade, (to - from) / 2))
  const inAlpha = Math.min(1, Math.max(0, (time - from) / f))
  const outAlpha = Math.min(1, Math.max(0, (to - time) / f))
  const v = Math.min(inAlpha, outAlpha)
  // Weiches Ein- und Ausblenden statt linear.
  return v * v * (3 - 2 * v)
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  sw: number,
  sh: number,
  w: number,
  h: number,
  zoom = 1,
) {
  if (!sw || !sh) return
  const scale = Math.max(w / sw, h / sh) * zoom
  const dw = sw * scale
  const dh = sh * scale
  ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

function drawGradient(ctx: CanvasRenderingContext2D, presetId: string, w: number, h: number) {
  const preset = GRADIENTS.find((g) => g.id === presetId) ?? GRADIENTS[0]
  const [a, b, c] = preset.stops
  const linear = ctx.createLinearGradient(0, 0, 0, h)
  linear.addColorStop(0, a)
  linear.addColorStop(1, c)
  ctx.fillStyle = linear
  ctx.fillRect(0, 0, w, h)

  // Weicher Lichtschein in der Mitte — gibt dem Bild Tiefe.
  const glow = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.7)
  glow.addColorStop(0, b)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalAlpha = 0.75
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha = 1
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  if (strength <= 0) return
  const g = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.25,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.75,
  )
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, `rgba(0,0,0,${strength})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

/** Text in Zeilen umbrechen, die in maxWidth passen. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let line = words[0]
  for (let i = 1; i < words.length; i++) {
    const candidate = `${line} ${words[i]}`
    if (ctx.measureText(candidate).width <= maxWidth) line = candidate
    else {
      lines.push(line)
      line = words[i]
    }
  }
  lines.push(line)
  return lines
}

/** Ein Wort mit seiner Breite und seiner Nummer im Vers. */
interface LaidOutWord {
  text: string
  index: number
  width: number
}

interface LaidOutLine {
  words: LaidOutWord[]
  width: number
}

/**
 * Breite eines Leerzeichens. In Quranschriften ist es sehr schmal gesetzt;
 * für die Wort-für-Wort-Darstellung brauchen wir einen sichtbaren Abstand.
 */
function spaceWidth(ctx: CanvasRenderingContext2D, fontPx: number): number {
  const measured = ctx.measureText('\u00a0').width
  return Math.max(measured, fontPx * 0.26)
}

/**
 * Arabischen Vers wortweise in Zeilen umbrechen.
 * Jedes Wort wird einzeln vermessen, damit es später einzeln
 * eingefärbt werden kann — innerhalb eines Wortes bleiben die
 * Buchstaben dabei normal verbunden.
 */
function wrapWords(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxWidth: number,
  fontPx: number,
): LaidOutLine[] {
  const gap = spaceWidth(ctx, fontPx)
  const lines: LaidOutLine[] = []
  let current: LaidOutWord[] = []
  let width = 0

  words.forEach((text, index) => {
    const w = ctx.measureText(text).width
    const added = current.length === 0 ? w : width + gap + w
    if (current.length > 0 && added > maxWidth) {
      lines.push({ words: current, width })
      current = [{ text, index, width: w }]
      width = w
    } else {
      current.push({ text, index, width: w })
      width = added
    }
  })
  if (current.length) lines.push({ words: current, width })
  return lines
}

interface Block {
  arabicLines: LaidOutLine[]
  arabicPx: number
  translationLines: string[]
  translationPx: number
  height: number
}

/**
 * Layout eines Verses. Passt die Schriftgröße automatisch an, bis der Text
 * in den sicheren Bereich passt — lange Verse werden also nie abgeschnitten.
 */
function layout(
  ctx: CanvasRenderingContext2D,
  clip: VerseClip,
  style: Style,
  w: number,
  h: number,
  showTranslation: boolean,
): Block {
  const ref = Math.min(w, h)
  const maxWidth = w * 0.84
  const maxHeight = h * 0.66
  let arabicPx = style.arabicSize * ref
  const words = clip.words.length ? clip.words : clip.arabic.split(/\s+/).filter(Boolean)

  for (let attempt = 0; attempt < 30; attempt++) {
    const translationPx = arabicPx * style.translationScale
    ctx.font = `${arabicPx}px ${ARABIC_FONT}`
    const arabicLines = wrapWords(ctx, words, maxWidth, arabicPx)
    ctx.font = `${translationPx}px ${LATIN_FONT}`
    const translationLines =
      showTranslation && clip.translation ? wrap(ctx, clip.translation, maxWidth * 0.94) : []

    const arabicHeight = arabicLines.length * arabicPx * 1.75
    const gap = translationLines.length ? arabicPx * 0.75 : 0
    const translationHeight = translationLines.length * translationPx * 1.45
    const height = arabicHeight + gap + translationHeight

    if (height <= maxHeight || arabicPx <= ref * 0.028) {
      return { arabicLines, arabicPx, translationLines, translationPx, height }
    }
    arabicPx *= 0.94
  }
  return { arabicLines: [], arabicPx, translationLines: [], translationPx: 0, height: 0 }
}

/** Welches Wort wird zur Zeit t rezitiert? -1, wenn noch keines. */
export function activeWord(clip: VerseClip, time: number): number {
  const times = clip.wordTimes
  if (!times || times.length < 2) return -1
  if (time < times[0]) return -1
  for (let i = 0; i < times.length - 1; i++) {
    if (time < times[i + 1]) return i
  }
  return times.length - 2
}

/** Zeichnet ein einzelnes Videobild. */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: Scene,
  time: number,
) {
  const { style } = scene
  const ref = Math.min(w, h)

  ctx.save()
  ctx.clearRect(0, 0, w, h)

  // 1. Hintergrund
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  if (scene.background.kind === 'gradient') {
    drawGradient(ctx, scene.background.preset, w, h)
  } else {
    const blurPx = (style.blur * ref) / 1080
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`
    // Leicht hineinzoomen, damit der Weichzeichner keine hellen Ränder zeigt.
    drawCover(
      ctx,
      scene.background.element,
      scene.background.width,
      scene.background.height,
      w,
      h,
      blurPx > 0 ? 1.08 : 1,
    )
    ctx.filter = 'none'
  }

  // 2. Abdunkeln und Vignette — sorgt dafür, dass der Text immer lesbar ist.
  if (style.darken > 0) {
    ctx.fillStyle = `rgba(0,0,0,${style.darken})`
    ctx.fillRect(0, 0, w, h)
  }
  drawVignette(ctx, w, h, style.vignette)

  // 3. Text
  const found = clipAt(scene.clips, time)
  if (found) {
    const { clip, index } = found
    const alpha = visibility(clip, index, scene.clips.length - 1, time, style.fadeDuration)
    const block = layout(ctx, clip, style, w, h, scene.showTranslation)
    const centerY = h * (0.12 + style.verticalAlign * 0.76)
    let y = centerY - block.height / 2

    ctx.save()
    ctx.globalAlpha = alpha
    applyAnimation(ctx, style.animation, alpha, w, h, ref)

    if (style.shadow > 0) {
      ctx.shadowColor = `rgba(0,0,0,${0.85 * style.shadow})`
      ctx.shadowBlur = ref * 0.022 * style.shadow
      ctx.shadowOffsetY = ref * 0.003
    }

    ctx.textBaseline = 'alphabetic'
    ctx.font = `${block.arabicPx}px ${ARABIC_FONT}`
    const arabicLineHeight = block.arabicPx * 1.75
    const gap = spaceWidth(ctx, block.arabicPx)
    const active = style.highlight === 'off' ? -1 : activeWord(clip, time)

    // Wörter einzeln setzen, von rechts nach links — nur so lässt sich das
    // gerade rezitierte Wort getrennt einfärben.
    ctx.textAlign = 'left'
    ctx.direction = 'ltr'
    const baseAlpha = ctx.globalAlpha
    for (const line of block.arabicLines) {
      y += arabicLineHeight
      const baseline = y - arabicLineHeight * 0.28
      let right = w / 2 + line.width / 2
      for (const word of line.words) {
        const x = right - word.width
        const state = wordAppearance(style, word.index, active, clip, time)
        if (state.alpha > 0.005) {
          ctx.globalAlpha = baseAlpha * state.alpha
          ctx.fillStyle = state.color
          if (state.glow > 0) {
            ctx.shadowColor = state.color
            ctx.shadowBlur = block.arabicPx * 0.5 * state.glow
          }
          ctx.fillText(word.text, x, baseline)
          if (state.glow > 0 && style.shadow > 0) {
            ctx.shadowColor = `rgba(0,0,0,${0.85 * style.shadow})`
            ctx.shadowBlur = Math.min(w, h) * 0.022 * style.shadow
          }
        }
        right -= word.width + gap
      }
    }
    ctx.globalAlpha = baseAlpha

    if (block.translationLines.length) {
      y += block.arabicPx * 0.75
      ctx.textAlign = 'center'
      ctx.direction = 'ltr'
      ctx.fillStyle = style.translationColor
      ctx.font = `${block.translationPx}px ${LATIN_FONT}`
      const lh = block.translationPx * 1.45
      for (const line of block.translationLines) {
        y += lh
        ctx.fillText(line, w / 2, y - lh * 0.3)
      }
    }
    ctx.restore()
  }

  // 4. Beschriftungen
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = ref * 0.012
  ctx.textAlign = 'center'
  ctx.direction = 'ltr'
  if (style.showSurahLabel && scene.surahLabel) {
    ctx.font = `${ref * 0.026}px ${LATIN_FONT}`
    ctx.fillStyle = 'rgba(255,255,255,0.72)'
    ctx.fillText(scene.surahLabel, w / 2, h * 0.085)
  }
  if (style.watermark) {
    ctx.font = `${ref * 0.022}px ${LATIN_FONT}`
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    ctx.fillText(style.watermark, w / 2, h * 0.955)
  }
  ctx.restore()
}

/** Farbe, Deckkraft und Leuchten eines einzelnen Wortes. */
function wordAppearance(
  style: Style,
  index: number,
  active: number,
  clip: VerseClip,
  time: number,
): { color: string; alpha: number; glow: number } {
  if (style.highlight === 'off' || active < 0) {
    return { color: style.arabicColor, alpha: 1, glow: 0 }
  }

  if (style.highlight === 'reveal') {
    if (index > active) return { color: style.arabicColor, alpha: 0, glow: 0 }
    // Das neue Wort blendet kurz ein, statt hart zu erscheinen.
    const appeared = clip.wordTimes[index] ?? clip.start
    const fade = Math.min(1, Math.max(0, (time - appeared) / 0.14))
    const isActive = index === active
    return {
      color: isActive ? style.highlightColor : style.arabicColor,
      alpha: isActive ? fade : 1,
      glow: isActive ? 0.35 * fade : 0,
    }
  }

  // 'glow': aktives Wort leuchtet, der Rest tritt zurück.
  if (index === active) return { color: style.highlightColor, alpha: 1, glow: 0.6 }
  return { color: style.arabicColor, alpha: style.dimOpacity, glow: 0 }
}

function applyAnimation(
  ctx: CanvasRenderingContext2D,
  animation: AnimationId,
  alpha: number,
  w: number,
  h: number,
  ref: number,
) {
  if (animation === 'rise') {
    ctx.translate(0, (1 - alpha) * ref * 0.05)
  } else if (animation === 'blur') {
    const px = (1 - alpha) * ref * 0.012
    if (px > 0.4) ctx.filter = `blur(${px}px)`
  } else if (animation === 'none') {
    ctx.globalAlpha = alpha > 0.02 ? 1 : 0
  }
  void w
  void h
}

/** Versnummer als arabisches Endzeichen, z. B. ۝٥ */
export function verseMarker(verse: number): string {
  return `۝${arabicNumber(verse)}`
}
