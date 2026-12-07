import '@fontsource-variable/ibm-plex-sans'
import './index.css'

import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'

import { queryClient } from './api/hooks'
import { App } from './App'
import { LoadFailure } from './components/LoadFailure'

registerSW({ immediate: true })

const root = document.getElementById('root')
if (!root) {
  throw new Error('Missing #root element')
}

createRoot(root).render(
  <StrictMode>
    <LoadFailure>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </LoadFailure>
  </StrictMode>,
)
