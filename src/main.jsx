import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/layout.css'
import './styles/components.css'
import './styles/inspector.css'
import './styles/mobile_drawer.css'
import './styles/map_search.css'
import './styles/collections.css'
import './styles/features_explore.css'
import './styles/features_ux.css'
import './styles/modals_tools.css'
import './styles/taxfree_center.css'
import './styles/tax_receipt_modal.css'
import './styles/living_circle.css'
import './styles/mobile_v2.css'
import './styles/commercial_polish.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { applyStaticUpdate } from './utils/versionCheck.js'

// Vite preload chunk failure recovery (e.g. tab kept open across a deploy)
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    applyStaticUpdate()
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

// Register PWA Service Worker with relative path (GitHub Pages subpath safe)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal if browser blocks SW in private mode
    });
  });
}
