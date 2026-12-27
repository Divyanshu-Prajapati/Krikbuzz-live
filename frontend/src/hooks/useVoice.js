import { useState, useRef, useEffect } from 'react'
export function useVoice(type, report) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const current = useRef(),
    [listening, set] = useState(false)
  useEffect(() => () => current.current?.abort(), [])
  function toggle() {
    if (listening) {
      current.current.abort()
      set(false)
      return
    }
    try {
      const r = (current.current = new Recognition())
      r.lang = 'en-IN'
      r.onresult = (e) => type(e.results[0][0].transcript.slice(0, 300))
      r.onerror = (e) => {
        if (e.error !== 'aborted')
          report('Voice input unavailable. Check microphone access or type your question.')
      }
      r.onend = () => set(false)
      report('')
      r.start()
      set(true)
    } catch {
      report('Unable to start dictation. Please type instead.')
    }
  }
  return { supported: !!Recognition, toggle, listening }
}
