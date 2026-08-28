# Quran Video Studio

Ein Werkzeug, das die Erstellung von Quran-Videos so weit wie möglich abnimmt:
Rezitation hochladen → Verse werden automatisch zum Ton synchronisiert →
fertiges Video herunterladen.

Alles läuft **im Browser auf dem eigenen Gerät**. Kein Server, kein Konto,
keine Kosten, nichts wird hochgeladen.

## Was die App heute kann

- **Sure und Verse wählen** — alle 114 Suren, 6236 Verse, offline enthalten
- **Übersetzung** wahlweise Deutsch (Bubenheim & Elyas), Englisch (Saheeh
  International) oder ohne
- **Eigene Rezitation hochladen** (MP3, M4A, WAV, OGG)
- **Automatische Synchronisation**: Die App findet die Atempausen im Audio und
  verteilt die Verse darauf — Korrektur per Ziehen in der Zeitleiste
- **Wort-für-Wort-Mitleuchten**: Die App schätzt aus Wortlänge und
  Lautstärkeverlauf, wann welches Wort rezitiert wird. Korrigieren geht per
  Ziehen oder indem man die Wörter einmal im Takt mittippt.
- **Aussehen**: Hintergrundverläufe oder eigenes Bild/Video, Schriftgröße,
  Farben, Textposition, Abdunklung, Weichzeichner, Vignette, Schatten,
  vier Text-Animationen, eigener Schriftzug
- **Export** als echtes MP4 (H.264 + AAC) in 9:16, 1:1 oder 16:9, 24/30/60 fps —
  über WebCodecs direkt im Browser; Browser ohne MP4-Kodierer bekommen WebM

Arabischer Text: Uthmani (Hafs). Schrift: Amiri Quran (SIL Open Font License).

## Entwicklung

```bash
npm install
npm run dev        # erzeugt vorher die Quran-Daten aus data-src/
npm run build
npm run test:e2e     # echter Browsertest inkl. Video-Export
npm run test:visual  # Bilder der Wort-für-Wort-Darstellung
```

### Aufbau

| Datei | Aufgabe |
| --- | --- |
| `src/lib/render.ts` | Zeichnet ein Videobild. **Vorschau und Export benutzen genau diese Funktion** — deshalb sieht der Export exakt aus wie die Vorschau. |
| `src/lib/words.ts` | Schätzt die Wortzeiten aus Wortgewicht und Lautstärkeverlauf |
| `src/lib/audio.ts` | Audio dekodieren, Lautstärke-Hüllkurve, automatische Verserkennung über die Pausen |
| `src/lib/export.ts` | Bild-für-Bild-Kodierung nach MP4/WebM (WebCodecs über mediabunny) |
| `src/lib/player.ts` | Wiedergabe der Vorschau |
| `src/store.ts` | Gesamter App-Zustand an einer Stelle |
| `scripts/build-quran-data.mjs` | Baut aus `data-src/` die Dateien in `public/data/` (eine JSON-Datei pro Sure) |

`public/data/` wird erzeugt und ist deshalb nicht eingecheckt.

## Quellen der Texte

- Arabisch (Uthmani, Hafs), Deutsch (Bubenheim & Elyas), Englisch (Saheeh
  International): [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api)
- Suren-Metadaten: [quran-json](https://www.npmjs.com/package/quran-json)
