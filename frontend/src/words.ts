export type Word = {
  hanzi: string
  /** Empty for words that aren't in the dictionary. */
  pinyin: string
  english: string
  /** All the dictionary's meanings. Any of them counts as right. */
  meanings: string[]
}

const simplify = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim().replace(/^(to be|to|a|an|the) (?=.)/, '')

export function matchesEnglish(word: Word, answer: string): boolean {
  const given = simplify(answer)
  return given !== '' && [word.english, ...word.meanings].some((m) => [m, ...m.split(/[,;]/)].some((a) => simplify(a) === given))
}
