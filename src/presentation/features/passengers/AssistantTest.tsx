import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { BookOpen, Send } from 'lucide-react'
import { conciergeReply, LANGUAGES, type ConciergeReply } from '@/domain/concierge'
import { occupiedIn } from '@/domain/lounge'
import type { DemoState, Language } from '@/domain/model'
import { wita } from '@/domain/time'
import { ratioText } from '@/lib/format'
import { LinkButton, SimTag } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { Tabs } from '../../ui/Tabs'

const SAMPLES: Record<Language, readonly string[]> = {
  ID: ['Jam berapa pesawat saya tiba?', 'Berapa harga mobil ke hotel?', 'Apakah lounge ramai?', 'Tolong bantu bagasi saya', 'Paspor saya hilang'],
  EN: ['When does my flight land?', 'How much is a car to the hotel?', 'Is the lounge quiet?', 'Where can I pay my bill?', 'Can you handle my immigration?'],
  ZH: ['我的航班几点到达？', '去酒店的车多少钱？', '贵宾室人多吗？', '可以帮我拿行李吗？', '我的签证有问题'],
  JA: ['フライトは何時に到着しますか？', 'ホテルまでの車はいくらですか？', 'ラウンジは混んでいますか？', '荷物を手伝ってください', 'ビザについて聞きたいです'],
}
const OPTIONS = (Object.keys(SAMPLES) as Language[]).map((value) => ({ value, label: LANGUAGES[value] }))

/** The records the assistant reads, with the value it would quote right now. */
function knowledge(s: DemoState): { name: string; now: string; to: string }[] {
  const flight = s.flights.find((f) => f.id === 'FLT-001')
  const tariff = s.tariffs.find((t) => t.status === 'Active')
  return [
    { name: 'Itinerary and AODB (simulated)', now: flight ? `${flight.displayNo} at ${wita(flight.estimatedAt)}` : 'No flight', to: '/operations' },
    { name: 'Service Catalogue', now: `Tariff ${tariff?.id}`, to: '/finance/tariffs' },
    { name: 'Lounge occupancy now', now: s.lounges.map((l) => `${l.name} ${occupiedIn(s, l)}/${l.capacity}`).join(', '), to: '/passengers/lounge' },
    { name: 'Lounge Policy', now: 'Wi-Fi, prayer room, opening rules', to: '/data/loungeMenu' },
    { name: 'Service requests', now: `${s.serviceRequests.length} today`, to: '/passengers/requests' },
    { name: 'Billing', now: `${s.invoices.length} invoices`, to: '/finance/invoices' },
  ]
}

/** Tries the assistant without writing to a guest. */
export function AssistantTest() {
  const { state } = useDemo()
  const [language, setLanguage] = useState<Language>('EN')
  const [turns, setTurns] = useState<readonly { question: string; reply: ConciergeReply }[]>([])
  const [text, setText] = useState('')
  const answers = state.conversations.flatMap((c) => c.messages).filter((m) => m.from === 'ai')

  const ask = (question: string) => setTurns((list) => [{ question, reply: conciergeReply(question, state) }, ...list])
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    ask(text.trim())
    setText('')
  }
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <CardHeader title="Test the assistant" action={<SimTag>Simulated AI</SimTag>} />
        <p className="mb-3 text-sm text-muted">Pick a question or type one. Answers stay on this page and no guest sees them.</p>
        <div className="no-scrollbar mb-3 overflow-x-auto">
          <Tabs label="Sample language" options={OPTIONS} value={language} onChange={setLanguage} />
        </div>
        <div className="flex flex-wrap gap-2">
          {SAMPLES[language].map((q) => (
            <button key={q} type="button" lang={language.toLowerCase()} onClick={() => ask(q)} className="min-h-8 cursor-pointer rounded-full border border-line-strong bg-raised px-3 py-1 text-left text-xs text-body hover:bg-control">
              {q}
            </button>
          ))}
        </div>
        <form onSubmit={onSubmit} className="mt-3">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a question"
            aria-label="Test question"
            trailing={
              <Button type="submit" variant="accent" size="icon-sm" aria-label="Ask" disabled={!text.trim()}>
                <Send aria-hidden className="size-4" />
              </Button>
            }
          />
        </form>
        <ol aria-live="polite" className="mt-4 space-y-4">
          {turns.map(({ question, reply }, i) => (
            <li key={turns.length - i} className="space-y-2">
              <p className="ml-auto w-fit max-w-[85%] rounded-panel bg-invert px-3 py-2 text-sm text-on-invert">{question}</p>
              <div className="max-w-[90%] rounded-panel bg-raised px-3 py-2.5 text-sm">
                <p>{reply.text}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  {LANGUAGES[reply.language]} · {reply.intent}
                  {reply.sources.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <BookOpen aria-hidden className="size-3.5" /> {reply.sources.join(', ')}
                    </span>
                  )}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {reply.link && <LinkButton to={reply.link.to}>{reply.link.label}</LinkButton>}
                  {reply.handover && <StatusPill tone="warning">Goes to a concierge</StatusPill>}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </Card>
      <div className="min-w-0 space-y-4">
        <Card>
          <CardHeader title="Answered without a person" action={<SimTag />} />
          <p className="text-[28px] font-medium tabular">{ratioText(answers.filter((m) => !m.reply?.handover).length, answers.length)}</p>
          <p className="text-xs text-muted">Share of the assistant's {answers.length} answers to guests today that needed no handover. Target 80%.</p>
        </Card>
        <Card>
          <CardHeader title="Knowledge sources" icon={<BookOpen aria-hidden className="size-5 text-muted" />} />
          <ul className="space-y-2">
            {knowledge(state).map((k) => (
              <li key={k.name}>
                <Link to={k.to} className="block rounded-panel bg-raised px-3 py-2.5 text-sm hover:bg-control">
                  <span className="block font-medium">{k.name}</span>
                  <span className="block text-xs text-muted">{k.now}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
