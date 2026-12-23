import { useEffect, useState } from 'react'
import HanziPractice from './HanziPractice'

const REPO_URL = 'https://github.com/lil-scrub/language-practice'

export default function App() {
  const [api, setApi] = useState<'checking' | 'ok' | 'down'>('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => setApi(r.ok ? 'ok' : 'down'))
      .catch(() => setApi('down'))
  }, [])

  return (
    <div style={{ fontFamily: 'system-ui', maxWidth: 640, margin: '0 auto', padding: '4rem 1rem', minHeight: '100vh', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <main style={{ flex: 1 }}>
        <h1>Language Practice</h1>
        <HanziPractice />
      </main>
      <footer style={{ color: '#888', fontSize: '0.85rem', borderTop: '1px solid #8884', paddingTop: '1rem' }}>
        <a href={REPO_URL} style={{ color: 'inherit' }}>View the source on GitHub</a>
        <form method="post" action="/api/auth/logout" style={{ float: 'right' }}>
          API: {api} · <button type="submit">Sign out</button>
        </form>
      </footer>
    </div>
  )
}
