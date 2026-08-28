/** Erzeugt eine Test-WAV-Datei: 4 "Verse" mit Pausen dazwischen. */
import { writeFileSync } from 'node:fs'

const rate = 44100
const verses = [2.0, 1.4, 1.8, 2.4] // Dauer je Vers
const gap = 0.7
const total = verses.reduce((a, b) => a + b + gap, 0) + 0.5
const samples = Math.round(total * rate)
const data = new Float32Array(samples)

let t = 0.5
for (const dur of verses) {
  const from = Math.round(t * rate)
  const to = Math.round((t + dur) * rate)
  for (let i = from; i < to; i++) {
    const local = (i - from) / rate
    const env = Math.min(1, local * 8) * Math.min(1, (to - i) / rate * 8)
    data[i] = 0.4 * env * Math.sin(2 * Math.PI * 180 * local) * (1 + 0.3 * Math.sin(2 * Math.PI * 3 * local))
  }
  t += dur + gap
}

const buf = Buffer.alloc(44 + samples * 2)
buf.write('RIFF', 0)
buf.writeUInt32LE(36 + samples * 2, 4)
buf.write('WAVE', 8)
buf.write('fmt ', 12)
buf.writeUInt32LE(16, 16)
buf.writeUInt16LE(1, 20)
buf.writeUInt16LE(1, 22)
buf.writeUInt32LE(rate, 24)
buf.writeUInt32LE(rate * 2, 28)
buf.writeUInt16LE(2, 32)
buf.writeUInt16LE(16, 34)
buf.write('data', 36)
buf.writeUInt32LE(samples * 2, 40)
for (let i = 0; i < samples; i++) {
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(data[i] * 32767))), 44 + i * 2)
}
writeFileSync(process.argv[2] ?? 'tests/test-recitation.wav', buf)
console.log(`WAV geschrieben: ${total.toFixed(1)}s, ${verses.length} Abschnitte`)
