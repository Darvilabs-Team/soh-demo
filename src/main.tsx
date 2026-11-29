import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, MemoryRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import './index.css'
import App from './App'
import { IconProvider } from './components/icons'
import { MotionRoot } from './components/motion'
import { BrandProvider, LangProvider, SessionProvider, ToastProvider } from './lib/hooks'
import { ThemeProvider } from './lib/theme'

// Static hosts use hash routing; the single-file shareable build keeps routes in memory.
const Router = import.meta.env.MODE === 'artifact' ? MemoryRouter : import.meta.env.VITE_HASH_ROUTER === '1' ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      {/* IconProvider sets the house icon weight; MotionRoot sets the house
          transition and honours the OS reduced-motion preference. Both sit
          above everything that renders so there is no unstyled first paint. */}
      <IconProvider><MotionRoot>
        <ThemeProvider><BrandProvider>
          <SessionProvider><LangProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </LangProvider></SessionProvider>
        </BrandProvider></ThemeProvider>
      </MotionRoot></IconProvider>
    </Router>
  </StrictMode>,
)
