import { useEffect, useRef, useState } from 'react'
import HanziWriter, { type CharacterJson } from 'hanzi-writer'

export default function StrokeOrder({ char }: { char: string }) {
  const target = useRef<HTMLDivElement>(null)
  const writer = useRef<HanziWriter | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = target.current!
    let cancelled = false
    // Served by the strokeData plugin in vite.config.ts.
    fetch(`/strokes/${encodeURIComponent(char)}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<CharacterJson>) : Promise.reject()))
      .then((data) => {
        if (cancelled) return
        writer.current = HanziWriter.create(el, char, {
          width: 130,
          height: 130,
          padding: 8,
          showCharacter: false,
          strokeColor: '#c0392b',
          outlineColor: '#cccccc',
          delayBetweenStrokes: 250,
          charDataLoader: () => data,
        })
        writer.current.animateCharacter()
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      writer.current = null
      el.replaceChildren()
    }
  }, [char])

  return (
    <button
      type="button"
      className="strokes"
      aria-label={`Replay stroke order for ${char}`}
      onClick={() => writer.current?.animateCharacter()}
    >
      <div ref={target} className="stroke-canvas" />
      {failed ? 'No stroke data' : '↻ Replay'}
    </button>
  )
}
