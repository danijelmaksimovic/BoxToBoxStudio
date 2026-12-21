import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './lib/zodConfig'
import { App } from './app/App'
import './app/pwa/install'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
