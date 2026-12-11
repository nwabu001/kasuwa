/**
 * Voice input through the browser's own speech recognition (Chrome on Android,
 * Edge, Safari). Nigerian English (en-NG) handles Pidgin sentences well; the
 * parser then reads the words. Where the browser has no speech recognition,
 * Kasuwa falls back to typing.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: { transcript: string }
}
interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type SpeechCtor = new () => SpeechRecognitionLike

function speechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export type SpeechError = 'not-supported' | 'denied' | 'no-speech' | 'other'

export function useSpeech(lang = 'en-NG') {
  const supported = speechCtor() != null
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<SpeechError | null>(null)
  const rec = useRef<SpeechRecognitionLike | null>(null)
  const finalText = useRef('')
  const onFinal = useRef<((text: string) => void) | null>(null)

  useEffect(() => () => rec.current?.abort(), [])

  const start = useCallback(
    (cb: (text: string) => void) => {
      const Ctor = speechCtor()
      if (!Ctor) {
        setError('not-supported')
        return
      }
      rec.current?.abort()
      const r = new Ctor()
      r.lang = lang
      r.continuous = false
      r.interimResults = true
      r.maxAlternatives = 1
      finalText.current = ''
      onFinal.current = cb
      setError(null)
      setInterim('')
      r.onresult = (e) => {
        let interimText = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]
          if (res.isFinal) finalText.current += res[0].transcript
          else interimText += res[0].transcript
        }
        setInterim((finalText.current + ' ' + interimText).trim())
      }
      r.onerror = (e) => {
        setError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'no-speech' ? 'no-speech' : 'other')
      }
      r.onend = () => {
        setListening(false)
        const text = finalText.current.trim()
        if (text) onFinal.current?.(text)
      }
      rec.current = r
      try {
        r.start()
        setListening(true)
      } catch {
        setError('other')
      }
    },
    [lang],
  )

  const stop = useCallback(() => rec.current?.stop(), [])

  return { supported, listening, interim, error, start, stop }
}
