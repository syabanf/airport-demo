import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { BookOpen, Mic, Send, UserRoundCheck } from 'lucide-react'
import { conciergeReply, type ConciergeReply } from '@/domain/concierge'
import { CSAT, QUEUE } from '@/domain/samples'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ratioText } from '@/lib/format'
import { LinkButton, PageIntro, SimTag } from '../../business/parts'
import { StatusPill } from '../../ui/Badge'
import { useAct, useDemo } from '../../hooks/demo'
import { Donut } from '../../charts/Donut'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select, areaClass } from '../../ui/Field'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/useToast'
import { maskedGuest } from './Journeys'

interface Turn {
  id: number
  question: string
  reply: ConciergeReply
  taken?: boolean
}

const SUGGESTIONS = ['Bisa siapkan mobil ke hotel setelah saya tiba?', 'When does my flight land?', 'Is the lounge quiet?', 'Can you handle my immigration?', 'Apakah ada Wi-Fi di lounge?']

export function Concierge() {
  const { state } = useDemo()
  const toast = useToast()
  const navigate = useNavigate()
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')

  function ask(question: string) {
    const q = question.trim()
    if (!q) return
    setTurns((list) => [...list, { id: list.length + 1, question: q, reply: conciergeReply(q, state) }])
    setText('')
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    ask(text)
  }
  function handover(id: number) {
    setTurns((list) => list.map((t) => (t.id === id ? { ...t, reply: { ...t.reply, handover: true } } : t)))
    toast({ title: 'Sent to the concierge queue', description: 'A person picks it up from the handover list.' })
  }
  const queue = turns.filter((t) => t.reply.handover)
  const resolved = turns.length - queue.length

  return (
    <>
      <PageIntro>The concierge answers from seeded sources, quotes from the catalogue and hands anything else to a person. It never books from free text.</PageIntro>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card className="flex min-h-[520px] flex-col">
          <CardHeader title="Concierge console" action={<SimTag>Simulated AI</SimTag>} />
          <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => ask(s)} className="h-8 shrink-0 cursor-pointer rounded-full border border-line-strong bg-raised px-3 text-xs text-body hover:bg-control">
                {s}
              </button>
            ))}
          </div>
          <ol aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto">
            {turns.length === 0 && <li className="text-sm text-muted">Pick a question above or type one, in Bahasa Indonesia or English.</li>}
            {turns.map((t) => (
              <li key={t.id} className="space-y-2">
                <p className="ml-auto w-fit max-w-[85%] rounded-panel bg-invert px-3 py-2 text-sm text-on-invert">{t.question}</p>
                <div className="max-w-[90%] rounded-panel bg-raised px-3 py-2.5 text-sm">
                  <p>{t.reply.text}</p>
                  {t.reply.sources.length > 0 && (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <BookOpen aria-hidden className="size-3.5" />
                      {t.reply.sources.join(' · ')}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {t.reply.offer && (
                      <Button size="sm" variant="soft" onClick={() => navigate('/passengers/JRN-001')}>
                        View quotation
                      </Button>
                    )}
                    {!t.reply.handover && (
                      <Button size="sm" variant="ghost" onClick={() => handover(t.id)}>
                        Talk to concierge
                      </Button>
                    )}
                    {t.reply.handover && <StatusPill tone="warning">Handed to concierge</StatusPill>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <form onSubmit={onSubmit} className="mt-3 flex gap-2">
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask the concierge" aria-label="Question for the concierge" className="flex-1" />
            <Button variant="ghost" size="icon" aria-label="Voice input" onClick={() => toast({ title: 'Voice is a simulated transcript', description: 'No audio is recorded or uploaded in this demo. Type the question instead.' })}>
              <Mic aria-hidden className="size-4" />
            </Button>
            <Button type="submit" variant="accent" size="icon" aria-label="Send" disabled={!text.trim()}>
              <Send aria-hidden className="size-4" />
            </Button>
          </form>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Self-resolution" action={<SimTag />} />
            <p className="text-[28px] font-medium tabular">{ratioText(resolved, turns.length)}</p>
            <p className="text-xs text-muted">
              {resolved} of {turns.length} questions answered without a person in this session. SRS target ≥ 80% (target only).
            </p>
          </Card>
          <Card>
            <CardHeader title="Handover queue" icon={<UserRoundCheck aria-hidden className="size-5 text-muted" />} />
            {queue.length === 0 ? (
              <p className="text-sm text-muted">Nothing waiting for a person.</p>
            ) : (
              <ul className="space-y-2">
                {queue.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
                    <span className="min-w-0 flex-1">{t.question}</span>
                    {t.taken ? (
                      <StatusPill tone="info">Taken over</StatusPill>
                    ) : (
                      <Button size="sm" variant="solid" onClick={() => setTurns((list) => list.map((x) => (x.id === t.id ? { ...x, taken: true } : x)))}>
                        Take over
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Guardrails" />
            <ul className="list-disc space-y-1 pl-5 text-sm text-body">
              <li>Prices, times and availability come from the catalogue, tariff and AODB mock.</li>
              <li>Bookings go through the structured quotation on JRN-001.</li>
              <li>Clearance, immigration and refunds always go to a person.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}

const AREA_OPTIONS = QUEUE.areas.map((a) => ({ value: a.id, label: a.label.replace(' (reference)', '') }))

export function Experience() {
  const { state } = useDemo()
  const { act } = useAct()
  const navigate = useNavigate()
  const [area, setArea] = useState(QUEUE.areas[0]?.id ?? 'ciq')
  const [activeSlice, setActiveSlice] = useState<string | null>(null)
  const [rating, setRating] = useState('4')
  const [comment, setComment] = useState('')
  const data = QUEUE.areas.find((a) => a.id === area) ?? QUEUE.areas[0]
  const peak = data ? Math.max(...data.high) : 0
  const peakSlot = data ? QUEUE.slots[data.high.indexOf(peak)] : undefined
  const tight = !!data && peak > data.capacity * 0.85
  const counts = { positive: 0, neutral: 0, negative: 0 }
  for (const f of state.feedback) counts[f.sentiment] += 1
  const slices = [
    { id: 'positive', label: 'Positive', value: counts.positive, color: seriesColor(2) },
    { id: 'neutral', label: 'Neutral', value: counts.neutral, color: seriesColor(0) },
    { id: 'negative', label: 'Negative', value: counts.negative, color: seriesColor(1) },
  ]
  const feedback = [...state.feedback].reverse().filter((f) => !activeSlice || f.sentiment === activeSlice)

  return (
    <>
      <PageIntro>Queue forecasts guide staffing and feedback opens service recovery. All counts and sentiment labels are synthetic.</PageIntro>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader title="Queue and occupancy forecast" action={<SimTag />} />
          <div className="no-scrollbar mb-3 overflow-x-auto">
            <Tabs label="Area" options={AREA_OPTIONS} value={area} onChange={setArea} />
          </div>
          {data && (
            <LineChart
              label={`${data.label} forecast, people per 30 minutes`}
              labels={QUEUE.slots}
              format={(v) => `${v} people`}
              onPick={() => navigate('/ground/roster')}
              series={[
                { id: 'forecast', label: 'Forecast', values: data.forecast, color: seriesColor(1), area: true },
                { id: 'high', label: 'High band', values: data.high, color: seriesColor(0), muted: true },
                { id: 'low', label: 'Low band', values: data.low, color: seriesColor(0), muted: true },
                { id: 'capacity', label: 'Capacity', values: data.forecast.map(() => data.capacity), color: seriesColor(2), muted: true },
              ]}
            />
          )}
          <div className={cn('mt-3 rounded-panel p-3 text-sm', tight ? 'bg-warning-soft text-warning' : 'bg-raised text-body')}>
            {tight
              ? `High band reaches ${peak} at ${peakSlot}, above 85% of capacity ${data?.capacity}. Recommend one extra staff member from ${peakSlot}. The supervisor decides; nothing is deployed automatically.`
              : 'Forecast stays below 85% of capacity. No extra staff recommended.'}
            <div className="mt-2">
              <LinkButton to="/ground/roster">Review roster</LinkButton>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Feedback sentiment" action={<SimTag>Simulated analysis</SimTag>} />
          <Donut
            label="Feedback by sentiment"
            slices={slices}
            active={activeSlice}
            onActive={setActiveSlice}
            onPick={(id) => setActiveSlice(activeSlice === id ? null : id)}
            size={180}
            className="mx-auto"
          >
            <span className="text-[28px] font-medium tabular">{state.feedback.length}</span>
            <span className="text-xs text-muted">responses</span>
          </Donut>
          <p className="mt-3 text-xs text-muted">Weekly CSAT (synthetic submitted ratings)</p>
          <LineChart label="Weekly CSAT" labels={CSAT.weeks} height={140} max={5} format={(v) => `${v.toFixed(1)} / 5`} series={[{ id: 'csat', label: 'CSAT', values: CSAT.score, color: seriesColor(2), area: true }]} />
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title={activeSlice ? `Feedback: ${activeSlice}` : 'Feedback and recovery'} action={activeSlice && <Button size="sm" variant="ghost" onClick={() => setActiveSlice(null)}>Clear filter</Button>} />
          <form
            className="mb-4 grid gap-2 rounded-panel bg-raised p-3 sm:grid-cols-[120px_1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              if (act({ type: 'submitFeedback', guestId: 'PAX-001', rating: Number(rating), text: comment }, 'Feedback recorded')) setComment('')
            }}
          >
            <Select aria-label="Rating" value={rating} onChange={(e) => setRating(e.target.value)} options={['5', '4', '3', '2', '1'].map((r) => ({ value: r, label: `${r} / 5` }))} />
            <textarea rows={1} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Synthetic feedback from Guest A, e.g. Pickup was late" aria-label="Feedback text" className={areaClass} />
            <Button type="submit" variant="soft" disabled={!comment.trim()}>
              Add feedback
            </Button>
          </form>
          <ul className="space-y-2">
            {feedback.map((f) => {
              const guest = state.guests.find((g) => g.id === f.guestId)
              return (
                <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
                  <span className="font-mono text-xs text-muted">{f.id}</span>
                  <span className="font-medium">{guest ? maskedGuest(guest) : f.guestId}</span>
                  <span className="tabular text-muted">{f.rating}/5</span>
                  <span className="min-w-0 flex-1 text-body">“{f.text}”</span>
                  <StatusPill tone={f.sentiment === 'positive' ? 'success' : f.sentiment === 'negative' ? 'danger' : 'neutral'}>{f.sentiment}</StatusPill>
                  <span className="font-mono text-xs text-muted">{wita(f.at)}</span>
                  {f.followUp === 'open' && (
                    <Button size="sm" variant="solid" onClick={() => act({ type: 'followUpFeedback', feedbackId: f.id }, 'Recovery follow-up done')}>
                      Mark recovered
                    </Button>
                  )}
                  {f.followUp === 'done' && <StatusPill tone="success">Recovered</StatusPill>}
                </li>
              )
            })}
          </ul>
          <p className="mt-3 text-xs text-muted">Recovery rate {ratioText(state.feedback.filter((f) => f.followUp === 'done').length, state.feedback.filter((f) => f.followUp).length)} · average rating {state.feedback.length ? (state.feedback.reduce((t, f) => t + f.rating, 0) / state.feedback.length).toFixed(1) : '—'} / 5</p>
        </Card>
      </div>
    </>
  )
}
