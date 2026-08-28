import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { useApp } from './store'
import { usePlayer } from './lib/player'

// Für automatisierte Tests greifbar — im Alltag ohne Wirkung.
;(window as unknown as Record<string, unknown>).__store = useApp
;(window as unknown as Record<string, unknown>).__player = usePlayer

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
