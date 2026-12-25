import '@fontsource/rozha-one/latin-400.css'
import '@fontsource/rozha-one/devanagari-400.css'
import '@fontsource/mukta/latin-400.css'
import '@fontsource/mukta/latin-600.css'
import '@fontsource/mukta/devanagari-400.css'
import '@fontsource/mukta/devanagari-600.css'
import '@fontsource/kalam/latin-400.css'
import '@fontsource/kalam/devanagari-400.css'
import './styles.css'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Maker } from './Maker.tsx'

const Hunt = lazy(() => import('./Hunt.tsx'))
const Results = lazy(() => import('./Results.tsx'))

function Page() {
  const [, first, id] = location.pathname.split('/')
  if (first === 'h' && id) return <Hunt id={decodeURIComponent(id)} />
  if (first === 'm' && id) return <Results id={decodeURIComponent(id)} />
  if (first) return (
    <main className="alone">
      <h1>This page is not here.</h1>
      <p><a className="button" href="/">Hide a name</a></p>
    </main>
  )
  return <Maker />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<p className="alone" role="status">Mixing the henna…</p>}><Page /></Suspense>
  </StrictMode>,
)
