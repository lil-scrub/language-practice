import { useEffect, useState, type FormEvent } from 'react'
import type { Word } from './words'

type Entry = { pinyin: string; english: string; meanings: string[] }
type Lookup = { hanzi: string; entries: Entry[] }

type Props = {
  /** The word to change, or null to add one. */
  editing: Word | null
  onSaved: (word: Word) => void
  onCancel: () => void
}

export default function WordEditor({ editing, onSaved, onCancel }: Props) {
  const [text, setText] = useState(editing?.hanzi ?? '')
  const [found, setFound] = useState<Lookup | null>(null)
  const [pinyin, setPinyin] = useState(editing?.pinyin ?? '')
  const [english, setEnglish] = useState(editing?.english ?? '')
  const [message, setMessage] = useState('')

  async function lookUp(hanzi: string): Promise<Lookup | null> {
    setMessage('')
    try {
      const response = await fetch(`/api/vocab/lookup?hanzi=${encodeURIComponent(hanzi)}`)
      if (response.ok) return await response.json()
      setMessage(response.status === 400 ? 'Type Chinese characters only.' : 'Couldn’t look that up. Try again.')
    } catch {
      setMessage('Couldn’t look that up. Try again.')
    }
    return null
  }

  useEffect(() => {
    if (editing) lookUp(editing.hanzi).then(setFound)
  }, [editing])

  function choose(entry: Entry | undefined) {
    setPinyin(entry?.pinyin ?? '')
    setEnglish(entry?.english ?? '')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!found) {
      const hanzi = text.replace(/\s/g, '')
      if (!hanzi) return
      const result = await lookUp(hanzi)
      if (result) {
        setFound(result)
        choose(result.entries[0])
      }
      return
    }
    const response = await fetch('/api/vocab/words', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hanzi: found.hanzi, pinyin, english }),
    }).catch(() => null)
    if (!response?.ok) {
      setMessage('Couldn’t save that word. Try again.')
      return
    }
    const word: Word = await response.json()
    setText('')
    setFound(null)
    choose(undefined)
    setMessage(editing ? '' : `Added ${word.hanzi}.`)
    onSaved(word)
  }

  function cancel() {
    setFound(null)
    setMessage('')
    onCancel()
  }

  return (
    <form className="editor" onSubmit={submit}>
      <h3>{editing ? `Edit ${editing.hanzi}` : 'Add a word'}</h3>
      {!found && !editing && (
        <input
          type="text"
          lang="zh-Hans"
          aria-label="Chinese word to add"
          placeholder="Chinese word, such as 苹果"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // A Return that ends a composition isn't a submit. Safari reports it as keyCode 229.
            if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
          }}
        />
      )}
      {found && (
        <>
          {!editing && <p className="prompt" lang="zh-Hans">{found.hanzi}</p>}
          {found.entries.length === 0 && <p>Not in the dictionary. You can still add it with your own English.</p>}
          {found.entries.map((entry) => (
            <label className="reading" key={entry.pinyin}>
              <input type="radio" name="reading" checked={entry.pinyin === pinyin} onChange={() => choose(entry)} />{' '}
              <strong>{entry.pinyin}</strong> {entry.meanings.slice(0, 4).join(' / ')}
            </label>
          ))}
          <label>
            English to quiz you on (separate alternatives with commas)
            <input type="text" required maxLength={200} value={english} onChange={(e) => setEnglish(e.target.value)} />
          </label>
        </>
      )}
      <div className="actions">
        {(found || !editing) && <button type="submit">{!found ? 'Look up' : editing ? 'Save' : 'Add'}</button>}
        {(found || editing) && <button type="button" onClick={cancel}>Cancel</button>}
      </div>
      <p className="message" role="status">{message}</p>
    </form>
  )
}
