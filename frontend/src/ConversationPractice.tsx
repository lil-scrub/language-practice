import { useState } from 'react'
import { speak } from './speech'
import { PHRASES, TOPICS, type Question, type Topic } from './topics'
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
      <p className="hint">Notes are saved in this browser only.</p>
    </section>
  )
}
