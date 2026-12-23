import { useState } from 'react'
import { speak } from './speech'
import { PHRASES, TOPICS, type Question, type Topic } from './topics'
import type { Word } from './words'
import './conversation.css'

const noteKey = (id: string) => `conversation-notes-${id}`

function useSavedToggle(key: string) {
  const [on, setOn] = useState(() => localStorage.getItem(key) !== 'off')
  const change = (value: boolean) => {
    localStorage.setItem(key, value ? 'on' : 'off')
    setOn(value)
  }
  return [on, change] as const
}

type Show = { pinyin: boolean; english: boolean }

function QuestionRow({ question, show }: { question: Question; show: Show }) {
  return (
    <div className="question">
      <div>
        <p className="hanzi" lang="zh-Hans">{question.hanzi}</p>
        {show.pinyin && <p className="pinyin" lang="zh-Latn">{question.pinyin}</p>}
        {show.english && <p>{question.english}</p>}
      </div>
      <button type="button" aria-label={`Play ${question.hanzi}`} onClick={() => speak(question.hanzi)}>🔊</button>
    </div>
  )
}

function QuestionList({ questions, show }: { questions: Question[]; show: Show }) {
  return (
    <ul>
      {questions.map((question) => (
        <li key={question.hanzi}><QuestionRow question={question} show={show} /></li>
      ))}
    </ul>
  )
}

function TopicCard({ topic, show }: { topic: Topic; show: Show }) {
  const [notes, setNotes] = useState(() => localStorage.getItem(noteKey(topic.id)) ?? '')
  return (
    <article>
      <h3>{topic.title}</h3>
      <div className="main-question"><QuestionRow question={topic.question} show={show} /></div>
      <details>
        <summary>Follow-up questions</summary>
        <QuestionList questions={topic.followUps} show={show} />
      </details>
      <textarea
        rows={2}
        aria-label={`Notes: ${topic.title}`}
        placeholder="Notes"
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value)
          localStorage.setItem(noteKey(topic.id), e.target.value)
        }}
      />
    </article>
  )
}

/** Finds new words in all the notes, then adds the ones left ticked to the vocab list. */
function NewWords() {
  const [words, setWords] = useState<Word[]>([])
  const [skipped, setSkipped] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const chosen = words.filter((w) => !skipped.includes(w.hanzi))

  const post = (url: string, body: unknown) =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => (r.ok ? r.json() : Promise.reject()))

  async function find() {
    setBusy(true)
    setMessage('')
    setSkipped([])
    try {
      const text = TOPICS.map((t) => localStorage.getItem(noteKey(t.id)) ?? '').join('\n')
      const found: Word[] = await post('/api/vocab/new-words', { text })
      setWords(found)
      if (!found.length) setMessage('No new Chinese words in your notes.')
    } catch {
      setMessage('Couldn’t check your notes. Try again, or refresh the page to sign in again.')
    } finally {
      setBusy(false)
    }
  }

  async function add() {
    setBusy(true)
    setMessage('')
    const failed: Word[] = []
    // One at a time, so they're learned in the order they came up.
    for (const word of chosen) {
      const { hanzi, pinyin, english } = word
      await post('/api/vocab/words', { hanzi, pinyin, english }).catch(() => failed.push(word))
    }
    const added = chosen.length - failed.length
    setWords(failed)
    setMessage(
      (added ? `Added ${added} word${added === 1 ? '' : 's'} to your vocab quiz. ` : '') +
        (failed.length ? 'Couldn’t add the words above. Try again.' : ''),
    )
    setBusy(false)
  }

  return (
    <div className="new-words">
      {words.length > 0 && (
        <>
          <h3>New words in your notes</h3>
          <ul>
            {words.map((w) => (
              <li key={w.hanzi}>
                <label>
                  <input
                    type="checkbox"
                    checked={!skipped.includes(w.hanzi)}
                    disabled={busy}
                    onChange={(e) =>
                      setSkipped((s) => (e.target.checked ? s.filter((h) => h !== w.hanzi) : [...s, w.hanzi]))
                    }
                  />{' '}
                  <span className="hanzi" lang="zh-Hans">{w.hanzi}</span> <span className="pinyin">{w.pinyin}</span> {w.english}
                </label>
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy || !chosen.length} onClick={add}>
            Add {chosen.length} to vocab quiz
          </button>{' '}
          <button type="button" disabled={busy} onClick={() => setWords([])}>Cancel</button>
        </>
      )}
      {words.length === 0 && <button type="button" disabled={busy} onClick={find}>Submit worksheet</button>}
      <p role="status">{message}</p>
    </div>
  )
}

export default function ConversationPractice() {
  const [pinyin, setPinyin] = useSavedToggle('conversation-pinyin')
  const [english, setEnglish] = useSavedToggle('conversation-english')
  const show = { pinyin, english }

  return (
    <section className="conversation">
      <h2>Conversation worksheet</h2>
      <div className="toggles">
        <label><input type="checkbox" checked={pinyin} onChange={(e) => setPinyin(e.target.checked)} /> Pinyin</label>
        <label><input type="checkbox" checked={english} onChange={(e) => setEnglish(e.target.checked)} /> English</label>
      </div>
      <details>
        <summary>Phrases for when you’re stuck</summary>
        <QuestionList questions={PHRASES} show={show} />
      </details>
      {TOPICS.map((topic) => <TopicCard key={topic.id} topic={topic} show={show} />)}
      <NewWords />
      <p className="hint">
        Write new words in your notes in Chinese characters, then submit to add them to your vocab quiz. Notes are saved in
        this browser only.
      </p>
    </section>
  )
}
