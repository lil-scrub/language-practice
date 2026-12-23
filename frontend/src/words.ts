export type Word = {
  hanzi: string
  /** One pinyin syllable per character, with tone marks, separated by spaces. */
  pinyin: string
  english: string
  /** Other English answers to count as right. Each part of `english` between commas already does. */
  accept?: string[]
}

// Adding a word with new characters? Also add them to the glob in StrokeOrder.tsx.
export const WORDS: Word[] = [
  { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello', accept: ['hi'] },
  { hanzi: '谢谢', pinyin: 'xiè xie', english: 'thank you', accept: ['thanks'] },
  { hanzi: '再见', pinyin: 'zài jiàn', english: 'goodbye', accept: ['bye', 'see you'] },
  { hanzi: '我', pinyin: 'wǒ', english: 'I, me' },
  { hanzi: '是', pinyin: 'shì', english: 'to be', accept: ['is', 'am', 'are', 'yes'] },
  { hanzi: '人', pinyin: 'rén', english: 'person', accept: ['people', 'human'] },
  { hanzi: '中国', pinyin: 'zhōng guó', english: 'China' },
  { hanzi: '中文', pinyin: 'zhōng wén', english: 'Chinese language', accept: ['Chinese', 'Mandarin'] },
  { hanzi: '朋友', pinyin: 'péng you', english: 'friend' },
  { hanzi: '老师', pinyin: 'lǎo shī', english: 'teacher', accept: ['instructor'] },
  { hanzi: '学生', pinyin: 'xué sheng', english: 'student', accept: ['pupil'] },
  { hanzi: '名字', pinyin: 'míng zi', english: 'name' },
  { hanzi: '今天', pinyin: 'jīn tiān', english: 'today' },
  { hanzi: '明天', pinyin: 'míng tiān', english: 'tomorrow' },
  { hanzi: '水', pinyin: 'shuǐ', english: 'water' },
  { hanzi: '茶', pinyin: 'chá', english: 'tea' },
  { hanzi: '吃饭', pinyin: 'chī fàn', english: 'to eat a meal', accept: ['eat', 'have a meal'] },
  { hanzi: '喜欢', pinyin: 'xǐ huan', english: 'to like' },
  { hanzi: '女儿', pinyin: 'nǚ ér', english: 'daughter' },
  { hanzi: '绿色', pinyin: 'lǜ sè', english: 'green' },
]

const simplify = (text: string) =>
  text.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim().replace(/^(to|a|an|the) /, '')

export function matchesEnglish(word: Word, answer: string): boolean {
  const given = simplify(answer)
  return given !== '' && [word.english, ...word.english.split(','), ...(word.accept ?? [])].some((a) => simplify(a) === given)
}
