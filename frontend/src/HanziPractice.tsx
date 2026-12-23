import { useRef, useState } from 'react'
import StrokeOrder from './StrokeOrder'
import { WORDS, syllableKeys } from './words'
import './hanzi.css'

/** Letters typed so far. Characters already picked from the candidate bar count as their full syllable. */
function typedKeys(text: string, hanzi: string, syllables: string[]): string {
  let next = 0
  let keys = ''
  for (const c of text.toLowerCase()) {
    if (c === hanzi[next]) keys += syllables[next++]
    else if (c === 'ü') keys += 'v'
    else if (/[a-z]/.test(c)) keys += c
  }
  return keys
}

export default function HanziPractice() {
  const [index, setIndex] = useState(0)
  const [text, setText] = useState('')
  const [composing, setComposing] = useState(false)
  const [fromMemory, setFromMemory] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const word = WORDS[index]
  const syllables = syllableKeys(word)
  const target = syllables.join('')
  const answer = text.replace(/\s/g, '')
  const correct = !composing && answer === word.hanzi
  const showAnswer = !fromMemory || revealed || correct
  const typed = correct ? target : typedKeys(text, word.hanzi, syllables)

  let message = ''
  if (correct) message = '✓ Correct! Press Return for the next word.'
  else if (!composing && /[a-z]/i.test(answer))
    message = 'Those are plain letters. Switch to your Pinyin keyboard and try again.'
  else if (!composing && answer && !word.hanzi.startsWith(answer))
    message = 'Not quite. Delete it and pick a different candidate.'

  function next() {
    setIndex((index + 1) % WORDS.length)
    setText('')
    setComposing(false)
    setRevealed(false)
    input.current?.focus()
  }

  let position = 0
  return (
    <section className="hanzi">
      <header>
        <h2>Hanzi practice</h2>
        <span>{index + 1} / {WORDS.length}</span>
      </header>
      <label>
        <input
          type="checkbox"
          checked={fromMemory}
          onChange={(e) => {
            setFromMemory(e.target.checked)
            setRevealed(false)
          }}
        />{' '}
        From memory (hide the characters and keys)
      </label>

      <p className="english">{word.english}</p>
      {showAnswer ? (
        <>
          <p className="character" lang="zh-Hans">{word.hanzi}</p>
          <p className="pinyin">{word.pinyin}</p>
          <div className="keys" aria-label={`Type ${target}, then Space`}>
            {syllables.map((syllable, s) => (
              <span className="syllable" key={s}>
                {[...syllable].map((key) => {
                  const i = position++
                  const state = i >= typed.length ? '' : typed[i] === key ? 'hit' : 'miss'
                  return <kbd key={i} className={state}>{key}</kbd>
                })}
              </span>
            ))}
            <kbd className={`space ${correct ? 'hit' : ''}`}>space</kbd>
          </div>
          <p className="hint">
            Space picks the first candidate. If it’s a different word, press its number, or tap it on iPhone.
            {target.includes('v') && ' For ü, type v.'}
          </p>
          <div className="stroke-row">
            {[...word.hanzi].map((char, i) => <StrokeOrder key={`${index}-${i}`} char={char} />)}
          </div>
        </>
      ) : (
        <button type="button" onClick={() => { setRevealed(true); input.current?.focus() }}>
          Show answer
        </button>
      )}

      <input
        ref={input}
        className="answer"
        lang="zh-Hans"
        aria-label="Type the Chinese characters"
        placeholder="Type here with your Chinese keyboard"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={(e) => {
          setComposing(false)
          setText(e.currentTarget.value)
        }}
        onKeyDown={(e) => {
          // Safari reports the Return that ends a composition as keyCode 229.
          if (e.key === 'Enter' && correct && !e.nativeEvent.isComposing && e.keyCode !== 229) next()
        }}
      />
      <p className="message" role="status">{message}</p>
      <button type="button" onClick={next}>{correct ? 'Next' : 'Skip'}</button>

      <details>
        <summary>Set up a Chinese keyboard on Mac or iPhone</summary>
        <p>
          <strong>Mac:</strong> System Settings → Keyboard → Text Input → Edit → + → Chinese, Simplified →
          Pinyin – Simplified. Switch keyboards with Control-Space or the 🌐 key.
        </p>
        <p>
          <strong>iPhone / iPad:</strong> Settings → General → Keyboard → Keyboards → Add New Keyboard →
          Chinese (Simplified) → Pinyin – QWERTY. Add Handwriting too if you want to draw the characters
          using the stroke order shown here. Switch keyboards with the 🌐 key.
        </p>
      </details>
    </section>
  )
}
