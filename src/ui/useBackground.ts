/** Lädt den gewählten Hintergrund als Bild- bzw. Videoelement für die Vorschau. */
import { useEffect, useRef, useState } from 'react'
import type { Background } from '../types'

export interface LoadedBackground {
  element: HTMLImageElement | HTMLVideoElement
  width: number
  height: number
  isVideo: boolean
}

export function useBackground(background: Background): LoadedBackground | null {
  const [loaded, setLoaded] = useState<LoadedBackground | null>(null)
  const current = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    let cancelled = false
    current.current?.pause()
    current.current = null

    if (background.kind === 'gradient') {
      setLoaded(null)
      return
    }

    if (background.kind === 'image') {
      const img = new Image()
      img.onload = () => {
        if (!cancelled) {
          setLoaded({
            element: img,
            width: img.naturalWidth,
            height: img.naturalHeight,
            isVideo: false,
          })
        }
      }
      img.onerror = () => !cancelled && setLoaded(null)
      img.src = background.url
      return () => {
        cancelled = true
      }
    }

    const video = document.createElement('video')
    video.src = background.url
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.preload = 'auto'
    video.onloadeddata = () => {
      if (cancelled) return
      current.current = video
      setLoaded({
        element: video,
        width: video.videoWidth,
        height: video.videoHeight,
        isVideo: true,
      })
    }
    video.onerror = () => !cancelled && setLoaded(null)
    return () => {
      cancelled = true
      video.pause()
      video.removeAttribute('src')
    }
  }, [background])

  return loaded
}
