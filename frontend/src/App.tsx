import { useEffect, useState } from 'react'
import VocabPractice from './VocabPractice'
import './app.css'

const REPO_URL = 'https://github.com/lil-scrub/language-practice'

function useHash() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return hash
}

function Landing() {
  return (
    <nav className="modes" aria-label="Practice modes">
      <a href="#/vocab">
        <strong>Vocab practice</strong>
        <span>Learn words, then quiz yourself on meaning, writing and listening.</span>
      </a>
      <a href="#/conversation">
        <strong>Conversation practice</strong>
        <span>Under construction.</span>
      </a>
    </nav>
  )
}

function ConversationPractice() {
  return (
    <section>
      <h2>Conversation practice</h2>
      <p>Under construction.</p>
    </section>
  )
}

export default function App() {
  const hash = useHash()
  const [api, setApi] = useState<'checking' | 'ok' | 'down'>('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => setApi(r.ok ? 'ok' : 'down'))
      .catch(() => setApi('down'))
  }, [])

  const page =
    hash === '#/vocab' ? <VocabPractice /> : hash === '#/conversation' ? <ConversationPractice /> : null

  return (
    <div style={{ fontFamily: 'system-ui', maxWidth: 640, margin: '0 auto', padding: '4rem 1rem', minHeight: '100vh', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <main style={{ flex: 1 }}>
        <h1>Language Practice</h1>
        {page ? (
          <>
            <a href="#/">← All practice</a>
            {page}
          </>
        ) : (
          <Landing />
        )}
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
