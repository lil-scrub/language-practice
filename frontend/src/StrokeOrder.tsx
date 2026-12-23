import { useEffect, useRef, useState } from 'react'
import HanziWriter, { type CharacterJson } from 'hanzi-writer'

// Vite needs a literal pattern, so only the characters used in words.ts are bundled.
const strokeData = import.meta.glob<CharacterJson>(
  '/node_modules/hanzi-writer-data/{你,好,谢,再,见,我,是,人,中,国,文,朋,友,老,师,学,生,名,字,今,天,明,水,茶,吃,饭,喜,欢,女,儿,绿,色}.json',
  { import: 'default' },
)

export default function StrokeOrder({ char }: { char: string }) {
  const target = useRef<HTMLDivElement>(null)
  const writer = useRef<HanziWriter | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = target.current!
    let cancelled = false
    const load = strokeData[`/node_modules/hanzi-writer-data/${char}.json`]
    if (!load) {
      setFailed(true)
      return
    }
    load()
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
