import { useEffect, useState, type FormEvent } from 'react'
import StrokeOrder from './StrokeOrder'
import { canSpeak, speak } from './speech'
import WordEditor from './WordEditor'
import { matchesEnglish, type Word } from './words'
import './vocab.css'

const LEVELS = ['Learn', 'Chinese → English', 'English → hanzi', 'Sound → hanzi']
const NEW_PER_DAY_KEY = 'vocab-new-per-day'
/** When nothing else is left, words due within this time come up early instead of making you wait. */
const LOOK_AHEAD_MS = 15 * 60_000

type ApiProgress = {
  hanzi: string
  level: number
  seen: number
  correct: number
  wrong: number
  due_in_ms: number
  introduced_ms_ago: number
}
type Progress = ApiProgress & { dueAt: number; introducedAt: number }
type ProgressMap = Record<string, Progress>
type Card = { word: Word; level: number; seen: number }

const withTimes = (p: ApiProgress): Progress => ({
  ...p,
  dueAt: Date.now() + p.due_in_ms,
  introducedAt: Date.now() - p.introduced_ms_ago,
})

const isToday = (time: number) => new Date(time).toDateString() === new Date().toDateString()

/** Due words first, then new ones, then words due shortly. Avoids repeating the last word if it can. */
function pickCard(words: Word[], progress: ProgressMap, newLimit: number, last?: string): Card | null {
  const now = Date.now()
  const started = words.filter((w) => progress[w.hanzi]).sort(
    (a, b) => progress[a.hanzi].dueAt - progress[b.hanzi].dueAt,
  )
  const newToday = started.filter((w) => isToday(progress[w.hanzi].introducedAt)).length
  const soon = started.filter((w) => progress[w.hanzi].dueAt <= now + LOOK_AHEAD_MS)
  const word =
    soon.find((w) => progress[w.hanzi].dueAt <= now && w.hanzi !== last) ??
    (newToday < newLimit ? words.find((w) => !progress[w.hanzi]) : undefined) ??
    soon.find((w) => w.hanzi !== last) ??
    soon[0]
  if (!word) return null
  const p = progress[word.hanzi]
  return { word, level: p?.level ?? 1, seen: p?.seen ?? 0 }
}

function formatWait(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  const [n, unit] =
    minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.round(minutes / 60), 'hour'] : [Math.round(minutes / 1440), 'day']
  return `${n} ${unit}${n === 1 ? '' : 's'}`
}

function WordDetails({ word }: { word: Word }) {
  const others = word.meanings.filter((m) => m !== word.english).slice(0, 4)
  return (
    <>
      <p className="character" lang="zh-Hans">{word.hanzi}</p>
      <p className="pinyin">
        {word.pinyin} <button type="button" onClick={() => speak(word.hanzi)}>🔊 Play</button>
      </p>
      <p className="english">{word.english}</p>
      {others.length > 0 && <p className="others">Also: {others.join(' / ')}</p>}
      <div className="stroke-row">
        {[...word.hanzi].map((char, i) => <StrokeOrder key={i} char={char} />)}
      </div>
    </>
  )
}

function Quiz({ card, saving, onGrade }: { card: Card; saving: boolean; onGrade: (correct: boolean) => void }) {
  const { word, level } = card
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<'right' | 'wrong' | null>(null)

  useEffect(() => {
    if (level === 1 || level === 4) speak(word.hanzi)
  }, [word, level])

  function submit(e: FormEvent) {
    e.preventDefault()
    const answer = text.replace(/\s/g, '')
    if (!answer) return
    if (level > 2 && /[a-z]/i.test(answer)) {
      setMessage('Those are plain letters. Switch to your Pinyin keyboard and try again.')
      return
    }
    setResult((level === 2 ? matchesEnglish(word, text) : answer === word.hanzi) ? 'right' : 'wrong')
  }

  const continueButton = (label: string, correct: boolean) => (
    <button
      type="button"
      className="primary"
      autoFocus
      disabled={saving}
      // Holding Return down must not skip past the answer.
      onKeyDown={(e) => e.repeat && e.preventDefault()}
      onClick={() => onGrade(correct)}
    >
      {label}
    </button>
  )

  if (level === 1) {
    return (
      <>
        <WordDetails word={word} />
        {continueButton('Got it', true)}
      </>
    )
  }

  if (result) {
    return (
      <>
        <p className={`result ${result}`} role="status">
          {result === 'right' ? '✓ Correct' : text.trim() ? `✗ You wrote “${text.trim()}”` : '✗ Here’s the answer'}
        </p>
        <WordDetails word={word} />
        <div className="actions">
          {continueButton('Next', result === 'right')}
          {result === 'wrong' && level === 2 && text.trim() && (
            <button type="button" disabled={saving} onClick={() => onGrade(true)}>I was right</button>
          )}
        </div>
      </>
    )
  }

  return (
    <form onSubmit={submit}>
      {level === 2 && <p className="character" lang="zh-Hans">{word.hanzi}</p>}
      {level === 3 && <p className="prompt">{word.english}</p>}
      {level === 4 && (
        <p>
          <button type="button" className="sound" onClick={() => speak(word.hanzi)}>🔊 Play sound</button>
          {!canSpeak() && ' This browser has no Chinese voice. Add one in your device’s spoken content settings.'}
        </p>
      )}
      <input
        key={level}
        className="answer"
        autoFocus
        lang={level === 2 ? 'en' : 'zh-Hans'}
        aria-label={level === 2 ? 'Type the English meaning' : 'Type the Chinese characters'}
        placeholder={level === 2 ? 'English meaning' : 'Write the hanzi'}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setMessage('')
        }}
        onKeyDown={(e) => {
          // A Return that ends a composition isn't an answer. Safari reports it as keyCode 229.
          if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
        }}
      />
      <p className="message" role="status">{message}</p>
      <div className="actions">
        <button type="submit" className="primary">Check</button>
        <button type="button" onClick={() => { setText(''); setResult('wrong') }}>I don’t know</button>
      </div>
    </form>
  )
}

export default function VocabPractice() {
  const [words, setWords] = useState<Word[]>([])
  const [editing, setEditing] = useState<Word | null>(null)
  const [progress, setProgress] = useState<ProgressMap | null>(null)
  const [card, setCard] = useState<Card | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [newPerDay, setNewPerDay] = useState(() => Number(localStorage.getItem(NEW_PER_DAY_KEY)) || 5)
  const [extra, setExtra] = useState(0)

  useEffect(() => {
    fetch('/api/vocab')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: { words: Word[]; progress: ApiProgress[] }) => {
        const loaded = Object.fromEntries(data.progress.map((r) => [r.hanzi, withTimes(r)]))
        setProgress(loaded)
        setWords(data.words)
        setCard(pickCard(data.words, loaded, newPerDay))
      })
      .catch(() => setError('Couldn’t load your progress. Refresh the page to try again.'))
    // Only on first load; later changes to the setting are handled below.
  }, [])

  // While finished, keep checking for words that have come due.
  useEffect(() => {
    if (!progress || card) return
    const timer = setInterval(() => setCard(pickCard(words, progress, newPerDay + extra)), 30_000)
    return () => clearInterval(timer)
  }, [words, progress, card, newPerDay, extra])

  async function grade(correct: boolean) {
    if (!card || !progress || saving) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/vocab/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hanzi: card.word.hanzi, seen: card.seen, correct }),
      })
      if (!response.ok) throw new Error()
      const updated = { ...progress, [card.word.hanzi]: withTimes(await response.json()) }
      setProgress(updated)
      setCard(pickCard(words, updated, newPerDay + extra, card.word.hanzi))
    } catch {
      setError('Couldn’t save that answer. Try again, or refresh the page to sign in again.')
    } finally {
      setSaving(false)
    }
  }

  function changeNewPerDay(value: number) {
    localStorage.setItem(NEW_PER_DAY_KEY, String(value))
    setNewPerDay(value)
    if (progress && !card) setCard(pickCard(words, progress, value + extra))
  }

  function wordSaved(word: Word) {
    const known = words.some((w) => w.hanzi === word.hanzi)
    const updated = known ? words.map((w) => (w.hanzi === word.hanzi ? word : w)) : [word, ...words]
    setWords(updated)
    setEditing(null)
    if (progress && !card) setCard(pickCard(updated, progress, newPerDay + extra))
  }

  async function remove(word: Word) {
    setError('')
    const response = await fetch(`/api/vocab/words/${encodeURIComponent(word.hanzi)}`, { method: 'DELETE' }).catch(() => null)
    if (response?.ok) setWords((current) => current.filter((w) => w.hanzi !== word.hanzi))
    else setError(`Couldn’t remove ${word.hanzi}. Try again.`)
  }

  if (!progress) return <p role="status">{error || 'Loading…'}</p>

  const started = words.filter((w) => progress[w.hanzi])
  const nextDue = Math.min(...started.map((w) => progress[w.hanzi].dueAt))

  return (
    <section className="vocab">
      <header>
        <h2>Vocab practice</h2>
        {card && <span>Level {card.level}: {LEVELS[card.level - 1]}</span>}
      </header>

      {card ? (
        <Quiz key={`${card.word.hanzi}-${card.seen}`} card={card} saving={saving} onGrade={grade} />
      ) : (
        <>
          <p className="prompt">All done for now 🎉</p>
          {started.length > 0 && <p>Your next word is due in {formatWait(nextDue - Date.now())}.</p>}
          {started.length < words.length && (
            <button
              type="button"
              className="primary"
              onClick={() => {
                const newToday = started.filter((w) => isToday(progress[w.hanzi].introducedAt)).length
                const limit = newToday + 5
                setExtra(limit - newPerDay)
                setCard(pickCard(words, progress, limit))
              }}
            >
              Learn more new words
            </button>
          )}
        </>
      )}
      {error && <p className="result wrong" role="alert">{error}</p>}

      <WordEditor key={editing?.hanzi ?? 'new'} editing={editing} onSaved={wordSaved} onCancel={() => setEditing(null)} />
      <details>
        <summary>My words: {started.length} of {words.length} started</summary>
        <table>
          <thead>
            <tr><th>Word</th><th>Level</th><th>Right</th><th>Wrong</th><th>Next</th><th></th></tr>
          </thead>
          <tbody>
            {/* The word being quizzed is left out, so the table can't give its answer away. */}
            {words.filter((w) => w.hanzi !== card?.word.hanzi).map((w) => {
              const p: Progress | undefined = progress[w.hanzi]
              return (
                <tr key={w.hanzi}>
                  <td><span lang="zh-Hans">{w.hanzi}</span> {w.english}</td>
                  <td>{p?.level ?? 'New'}</td>
                  <td>{p?.correct ?? 0}</td>
                  <td>{p?.wrong ?? 0}</td>
                  <td>{!p ? '–' : p.dueAt <= Date.now() ? 'now' : formatWait(p.dueAt - Date.now())}</td>
                  <td>
                    <button type="button" aria-label={`Edit ${w.hanzi}`} onClick={() => setEditing(w)}>Edit</button>{' '}
                    <button type="button" aria-label={`Remove ${w.hanzi}`} onClick={() => remove(w)}>Remove</button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </details>
      <details>
        <summary>Settings</summary>
        <label>
          New words a day{' '}
          <select value={newPerDay} onChange={(e) => changeNewPerDay(Number(e.target.value))}>
            {[3, 5, 10, 20].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      </details>
      <p className="others">
        Dictionary: <a href="https://cc-cedict.org/">CC-CEDICT</a>,{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
      </p>
      <details>
        <summary>Set up a Chinese keyboard on Mac or iPhone</summary>
        <p>
          <strong>Mac:</strong> System Settings → Keyboard → Text Input → Edit → + → Chinese, Simplified →
          Pinyin – Simplified. Switch keyboards with Control-Space or the 🌐 key. For ü, type v.
        </p>
        <p>
          <strong>iPhone / iPad:</strong> Settings → General → Keyboard → Keyboards → Add New Keyboard →
          Chinese (Simplified) → Pinyin – QWERTY. Add Handwriting too if you want to draw the characters.
          Switch keyboards with the 🌐 key.
        </p>
      </details>
    </section>
  )
}
