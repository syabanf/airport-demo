import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Mic, Send } from 'lucide-react'
import { LANGUAGES } from '@/domain/concierge'
import type { ChatMessage } from '@/domain/care'
import type { Language } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { SimTag } from '../../business/parts'
import { useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Input } from '../../ui/Field'
import { Screen } from '../phone'
import { useMyJourney } from './useMyJourney'

const SAMPLES: Record<Language, readonly string[]> = {
  ID: ['Bisa siapkan mobil ke hotel setelah saya tiba?', 'Apakah lounge sedang ramai?', 'Tolong bantu bawa koper saya', 'Wifi di lounge apa?'],
  EN: ['When does my flight land?', 'Is the lounge quiet?', 'Can you clear my immigration?', 'Where do I pay my bill?'],
  ZH: ['我的航班什么时候到达？', '贵宾室安静吗？', '可以帮我拿行李吗？'],
  JA: ['ラウンジは静かですか？', 'ホテルまでの車をお願いします', '荷物を運んでもらえますか？'],
}
const HELLO: Record<Language, string> = {
  ID: 'Halo, saya asisten concierge BEA. Tulis atau tekan mikrofon untuk bertanya.',
  EN: 'Hello, I am the BEA concierge assistant. Type a question or press the microphone.',
  ZH: '您好，我是 BEA 礼宾助手。请输入问题，或按麦克风提问。',
  JA: 'こんにちは、BEAのコンシェルジュ・アシスタントです。文字かマイクでご質問ください。',
}
const CODES = Object.keys(LANGUAGES) as Language[]

function Bubble({ message: m }: { message: ChatMessage }) {
  const own = m.from === 'guest'
  return (
    <li className={cn('max-w-[85%] rounded-[20px] px-4 py-3 text-sm', own ? 'ml-auto bg-invert text-on-invert' : 'bg-card shadow-card')}>
      {m.from === 'concierge' && <span className="mb-1 block text-[11px] font-semibold text-accent-text">Concierge lead</span>}
      {m.text}
      {m.reply && m.reply.sources.length > 0 && <span className="mt-2 block text-[11px] text-muted">From: {m.reply.sources.join(', ')}</span>}
      {m.reply?.link && (
        <Link to={m.reply.link.to} className={buttonStyles({ variant: 'soft', size: 'sm', className: 'mt-2' })}>
          {m.reply.link.label}
        </Link>
      )}
      <span className={cn('mt-1 block text-[11px] tabular', own ? 'opacity-60' : 'text-muted')}>
        {wita(m.at)}
        {m.voice && ' · voice'}
      </span>
    </li>
  )
}

export function GuestConcierge() {
  const { thread, guest } = useMyJourney()
  const store = useStore()
  const [language, setLanguage] = useState<Language>(guest?.language ?? 'EN')
  const [draft, setDraft] = useState('')
  const [listening, setListening] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const messages = thread?.messages ?? []
  const person = thread?.mode === 'person'

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])
  // The demo records nothing: after a short pause a sample sentence stands in for the transcript.
  useEffect(() => {
    if (!listening) return
    const timer = setTimeout(() => {
      setListening(false)
      store.exec({ type: 'askConcierge', text: SAMPLES[language][messages.length % SAMPLES[language].length]!, voice: true })
    }, 1600)
    return () => clearTimeout(timer)
  }, [listening, language, messages.length, store])

  // The thread shows every message at once, so a toast would only cover the composer.
  const ask = (text: string) => store.exec({ type: 'askConcierge', text }).ok
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (ask(draft)) setDraft('')
  }
  return (
    <Screen title="Concierge" kicker={<span className="inline-flex items-center gap-2">{person ? 'A person answers you' : 'AI assistant'} <SimTag /></span>} back="/guest">
      <div role="group" aria-label="Language" className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
        {CODES.map((code) => (
          <Button key={code} size="sm" variant={code === language ? 'solid' : 'card'} aria-pressed={code === language} className="shrink-0" onClick={() => setLanguage(code)}>
            {LANGUAGES[code]}
          </Button>
        ))}
      </div>
      <ul className="space-y-3" aria-live="polite">
        <li className="max-w-[85%] rounded-[20px] bg-card px-4 py-3 text-sm shadow-card">{HELLO[language]}</li>
        {messages.map((m, i) => (
          <Bubble key={i} message={m} />
        ))}
      </ul>
      {thread?.waitingSince && <p className="text-center text-xs text-muted">Waiting for the concierge since {wita(thread.waitingSince)}. Keep writing, your messages arrive.</p>}
      <div className="space-y-2 pb-16">
        {!person && (
          <div data-look="Questions to tap" className="flex flex-wrap gap-2 rounded-[20px]">
            {SAMPLES[language].map((q) => (
              <button key={q} type="button" onClick={() => ask(q)} className="cursor-pointer rounded-full border border-line-strong bg-raised px-3 py-1.5 text-left text-xs">
                {q}
              </button>
            ))}
          </div>
        )}
        {!person && (
          <Button size="sm" variant="ghost" onClick={() => store.exec({ type: 'callConcierge' })}>
            Talk to a person
          </Button>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={onSubmit} className="absolute inset-x-5 bottom-24 z-20 flex items-center gap-2 rounded-full bg-card p-1.5 shadow-float ring-1 ring-line">
        <Button variant={listening ? 'accent' : 'ghost'} size="icon-sm" aria-label={listening ? 'Stop listening' : 'Speak (simulated)'} aria-pressed={listening} onClick={() => setListening(!listening)}>
          <Mic aria-hidden className="size-4" />
        </Button>
        {listening ? (
          <p className="flex-1 animate-pulse text-sm text-muted">Listening (simulated)</p>
        ) : (
          <Input tone="card" className="h-9 min-w-0 flex-1 border-0 shadow-none" aria-label="Message" placeholder="Ask anything" value={draft} onChange={(e) => setDraft(e.target.value)} />
        )}
        <Button type="submit" variant="accent" size="icon-sm" aria-label="Send" disabled={!draft.trim()}>
          <Send aria-hidden className="size-4" />
        </Button>
      </form>
    </Screen>
  )
}
