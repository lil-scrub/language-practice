const synth = 'speechSynthesis' in window ? window.speechSynthesis : null

const chineseVoice = () => {
  const voices = synth?.getVoices().filter((v) => /^(zh|cmn)/i.test(v.lang)) ?? []
  return voices.find((v) => /^(zh|cmn)[-_](Hans[-_])?CN/i.test(v.lang)) ?? voices[0]
}

/** False only once the browser has listed its voices and none is Chinese. */
export const canSpeak = () => synth !== null && (synth.getVoices().length === 0 || chineseVoice() !== undefined)

export function speak(text: string) {
  if (!synth) return
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  utterance.rate = 0.8
  const voice = chineseVoice()
  if (voice) utterance.voice = voice
  synth.speak(utterance)
}
