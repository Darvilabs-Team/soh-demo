import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, MemoryRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import './index.css'
import App from './App'
import { BrandProvider, LangProvider, SessionProvider, ToastProvider } from './lib/hooks'
import { ThemeProvider } from './lib/theme'

// Static hosts use hash routing; the single-file shareable build keeps routes in memory.
const Router = import.meta.env.MODE === 'artifact' ? MemoryRouter : import.meta.env.VITE_HASH_ROUTER === '1' ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <ThemeProvider><BrandProvider>
        <SessionProvider><LangProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </LangProvider></SessionProvider>
      </BrandProvider></ThemeProvider>
    </Router>
  </StrictMode>,
)
