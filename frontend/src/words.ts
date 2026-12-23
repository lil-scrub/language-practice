export type Word = {
  hanzi: string
  /** One pinyin syllable per character, with tone marks, separated by spaces. */
  pinyin: string
  english: string
}

// Adding a word with new characters? Also add them to the glob in StrokeOrder.tsx.
export const WORDS: Word[] = [
  { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello' },
  { hanzi: '谢谢', pinyin: 'xiè xie', english: 'thank you' },
  { hanzi: '再见', pinyin: 'zài jiàn', english: 'goodbye' },
  { hanzi: '我', pinyin: 'wǒ', english: 'I, me' },
  { hanzi: '是', pinyin: 'shì', english: 'to be' },
  { hanzi: '人', pinyin: 'rén', english: 'person' },
  { hanzi: '中国', pinyin: 'zhōng guó', english: 'China' },
  { hanzi: '中文', pinyin: 'zhōng wén', english: 'Chinese language' },
  { hanzi: '朋友', pinyin: 'péng you', english: 'friend' },
  { hanzi: '老师', pinyin: 'lǎo shī', english: 'teacher' },
  { hanzi: '学生', pinyin: 'xué sheng', english: 'student' },
  { hanzi: '名字', pinyin: 'míng zi', english: 'name' },
  { hanzi: '今天', pinyin: 'jīn tiān', english: 'today' },
  { hanzi: '明天', pinyin: 'míng tiān', english: 'tomorrow' },
  { hanzi: '水', pinyin: 'shuǐ', english: 'water' },
  { hanzi: '茶', pinyin: 'chá', english: 'tea' },
  { hanzi: '吃饭', pinyin: 'chī fàn', english: 'to eat a meal' },
  { hanzi: '喜欢', pinyin: 'xǐ huan', english: 'to like' },
  { hanzi: '女儿', pinyin: 'nǚ ér', english: 'daughter' },
  { hanzi: '绿色', pinyin: 'lǜ sè', english: 'green' },
]

/** Keys to press for each character on a Pinyin keyboard: no tones, and v for ü. */
export function syllableKeys(word: Word): string[] {
  return word.pinyin.split(' ').map((syllable) =>
    syllable
      .normalize('NFD')
      .replace(/u\u0308/g, 'v')
      .replace(/[\u0300-\u036f]/g, ''),
  )
}
