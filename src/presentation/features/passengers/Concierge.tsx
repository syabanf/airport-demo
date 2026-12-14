import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookOpen, Bot, Mic, Send, UserRoundCheck } from 'lucide-react'
import { requestOpen, REQUEST_TYPES, type ChatMessage, type Conversation } from '@/domain/care'
import { conciergeReply, LANGUAGES } from '@/domain/concierge'
import type { DemoState, Guest, Language } from '@/domain/model'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro, RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Avatar } from '../../ui/Avatar'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { AssistantTest } from './AssistantTest'
import { MessageGuest } from './MessageGuest'

type Queue = 'waiting' | 'person' | 'ai'
const QUEUES: readonly { value: Queue; label: string }[] = [
  { value: 'waiting', label: 'Waiting' },
  { value: 'person', label: 'With a person' },
  { value: 'ai', label: 'Assistant' },
]
const queueOf = (c: Conversation): Queue => (c.waitingSince ? 'waiting' : c.mode)
const guestOf = (s: DemoState, c: Conversation) => s.guests.find((g) => g.id === c.guestId)
const waited = (s: DemoState, c: Conversation) => (c.waitingSince ? `${Math.max(0, diffMin(s.clock, c.waitingSince))} min` : undefined)

/** Longest wait first, then the latest message. */
const inboxOrder = (a: Conversation, b: Conversation) =>
  Number(!!b.waitingSince) - Number(!!a.waitingSince) ||
  (a.waitingSince && b.waitingSince ? Date.parse(a.waitingSince) - Date.parse(b.waitingSince) : Date.parse(b.messages.at(-1)?.at ?? '') - Date.parse(a.messages.at(-1)?.at ?? ''))

const READY: Record<Language, readonly string[]> = {
  ID: ['Saya cek sekarang dan membalas dalam 5 menit.', 'Petugas kami menunggu Anda di pintu lounge.'],
  EN: ['I am checking this now and will reply within 5 minutes.', 'An officer meets you at the lounge door.'],
  ZH: ['我马上核实，五分钟内回复您。', '工作人员会在贵宾室门口等您。'],
  JA: ['ただいま確認し、5分以内にご返信します。', '係員がラウンジの入口でお待ちしています。'],
}
/** The assistant's own answer when it has one, then ready lines in the guest's language. */
function suggestions(s: DemoState, thread: Conversation, guest: Guest): readonly string[] {
  const last = thread.messages.findLast((m) => m.from === 'guest')
  const draft = last && conciergeReply(last.text, s)
  return [...(draft && !draft.handover ? [draft.text] : []), ...READY[draft?.language ?? guest.language]]
}

function Inbox({ threads, selected, onPick }: { threads: readonly Conversation[]; selected?: string; onPick: (id: string) => void }) {
  const { state } = useDemo()
  const [queue, setQueue] = useParam('queue')
  const shown = threads.filter((c) => !queue || queueOf(c) === queue)
  const counts = Object.fromEntries(QUEUES.map((x) => [x.value, threads.filter((c) => queueOf(c) === x.value).length]))
  return (
    <Card className={cn(selected && 'hidden lg:block')}>
      <CardHeader title="Conversations" action={<MessageGuest guestIds={state.guests.map((g) => g.id)} label="New" size="sm" />} />
      <div className="mb-3 flex">
        <FilterChips label="Queue" options={QUEUES} value={queue as Queue | undefined} counts={counts} total={threads.length} onChange={setQueue} />
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">No conversation in this queue.</p>
      ) : (
        <ul className="space-y-1.5">
          {shown.map((c) => {
            const guest = guestOf(state, c)
            return (
              <li key={c.id}>
                <button type="button" aria-pressed={c.id === selected} onClick={() => onPick(c.id)} className={cn('flex w-full cursor-pointer items-start gap-3 rounded-panel p-3 text-left text-sm', c.id === selected ? 'bg-control' : 'bg-raised hover:bg-control')}>
                  <Avatar name={guest?.name ?? c.guestId} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{guest?.name ?? c.guestId}</span>
                      {c.waitingSince ? <span className="text-xs font-semibold text-warning tabular">waits {waited(state, c)}</span> : <span className="text-xs text-muted">{c.mode === 'ai' ? 'Assistant' : 'Person'}</span>}
                    </span>
                    <span className="block truncate text-xs text-muted">{c.messages.at(-1)?.text}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function Bubble({ m }: { m: ChatMessage }) {
  const guest = m.from === 'guest'
  return (
    <li className={cn('w-fit max-w-[88%] rounded-panel px-3 py-2.5 text-sm', guest ? 'bg-raised' : 'ml-auto', m.from === 'ai' && 'bg-info-soft text-info-text', m.from === 'concierge' && 'bg-invert text-on-invert')}>
      <p className="[overflow-wrap:anywhere]">{m.text}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] opacity-75">
        {m.voice && <Mic aria-label="Voice message" className="size-3" />}
        {guest ? 'Guest' : m.from === 'ai' ? 'Assistant' : 'Concierge'} · {wita(m.at)}
        {m.reply && ` · ${LANGUAGES[m.reply.language]}`}
        {m.reply?.handover && ' · handed to a person'}
      </p>
      {!!m.reply?.sources.length && (
        <p className="mt-1 flex items-center gap-1.5 text-[11px] opacity-75">
          <BookOpen aria-hidden className="size-3" /> {m.reply.sources.join(', ')}
        </p>
      )}
    </li>
  )
}

function Thread({ thread, guest, onBack }: { thread: Conversation; guest: Guest; onBack: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [text, setText] = useState('')
  const list = useRef<HTMLOListElement>(null)
  const count = thread.messages.length
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [count])
  const withPerson = thread.mode === 'person' && !thread.waitingSince
  return (
    <Card className="flex h-[min(720px,calc(100dvh-9rem))] flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="icon-sm" variant="ghost" aria-label="Back to conversations" className="lg:hidden" onClick={onBack}>
          <ArrowLeft aria-hidden className="size-4" />
        </Button>
        <h2 className="text-lg font-semibold">{guest.name}</h2>
        <StatusPill tone={thread.waitingSince ? 'warning' : thread.mode === 'ai' ? 'info' : 'success'}>{thread.waitingSince ? `Waiting ${waited(state, thread)}` : thread.mode === 'ai' ? 'Assistant answers' : 'With the concierge'}</StatusPill>
        <span className="ml-auto flex items-center gap-2">
          <RoleHint role="concierge" />
          {withPerson ? (
            <Button size="sm" onClick={() => act({ type: 'closeChat', conversationId: thread.id }, 'The assistant answers again')}>
              <Bot aria-hidden className="size-3.5" /> Return to the assistant
            </Button>
          ) : (
            <Button size="sm" variant="solid" onClick={() => act({ type: 'takeChat', conversationId: thread.id }, 'You have this conversation')}>
              <UserRoundCheck aria-hidden className="size-3.5" /> Take over
            </Button>
          )}
        </span>
      </div>
      <ol ref={list} aria-live="polite" aria-label={`Conversation with ${guest.name}`} className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {thread.messages.map((m, i) => (
          <Bubble key={i} m={m} />
        ))}
      </ol>
      <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto" role="group" aria-label="Suggested replies">
        {suggestions(state, thread, guest).map((reply) => (
          <button key={reply} type="button" title={reply} onClick={() => setText(reply)} className="h-8 max-w-64 shrink-0 cursor-pointer truncate rounded-full border border-line-strong bg-raised px-3 text-xs text-body hover:bg-control">
            {reply}
          </button>
        ))}
      </div>
      <form
        className="mt-2 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'messageGuest', guestId: guest.id, text }, `Sent to ${guest.name}`)) setText('')
        }}
      >
        <textarea rows={2} aria-label={`Reply to ${guest.name}`} placeholder={`Reply in ${LANGUAGES[guest.language]}`} className={cn(areaClass, 'resize-none')} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="accent" size="icon" aria-label="Send reply" disabled={!text.trim()}>
          <Send aria-hidden className="size-4" />
        </Button>
      </form>
    </Card>
  )
}

function GuestContext({ guest }: { guest: Guest }) {
  const { state } = useDemo()
  const journey = state.journeys.find((j) => j.guestIds.includes(guest.id))
  const flight = state.flights.find((f) => f.id === journey?.flightId)
  const lounge = state.reservations.find((r) => r.guestId === guest.id && (r.status === 'Reserved' || r.status === 'CheckedIn'))
  const trip = state.trips.find((t) => t.journeyId && t.journeyId === journey?.id)
  const requests = state.serviceRequests.filter((r) => r.guestId === guest.id && requestOpen(r))
  return (
    <Card>
      <CardHeader title="Guest" action={journey && <LinkButton to={`/passengers/${journey.id}`}>Open journey</LinkButton>} />
      <dl className="space-y-3 text-sm">
        {(
          [
            ['Profile', <><RecLink id={guest.id} /> {guest.tier}, {LANGUAGES[guest.language]}</>],
            ['Preference', guest.preference],
            ['Flight', flight ? `${flight.displayNo}, ${wita(flight.estimatedAt)} WITA` : 'No flight today'],
            ['Lounge', lounge ? <><RecLink id={lounge.id} /> {state.lounges.find((l) => l.id === lounge.loungeId)?.name}, {wita(lounge.startAt)} <Status status={lounge.status} /></> : 'No booking'],
            ['Trip', trip ? <><RecLink id={trip.id} /> pickup {wita(trip.pickupAt)}</> : 'No trip'],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        <div>
          <dt className="text-xs text-muted">Open requests</dt>
          <dd className="space-y-1">
            {requests.length === 0
              ? 'None'
              : requests.map((r) => (
                  <span key={r.id} className="flex flex-wrap items-center gap-2">
                    <RecLink id={r.id} /> {REQUEST_TYPES[r.kind].name} <Status status={r.status} />
                  </span>
                ))}
          </dd>
        </div>
      </dl>
    </Card>
  )
}

const VIEWS = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'test', label: 'Test the assistant' },
] as const

export function Concierge() {
  const { state } = useDemo()
  const [chat, setChat] = useParam('chat')
  const [view, setView] = useParam('view')
  const threads = state.conversations.toSorted(inboxOrder)
  // Wide screens always show a thread. Phones show the list until someone picks one.
  const thread = threads.find((c) => c.id === chat) ?? threads[0]
  const guest = thread && guestOf(state, thread)
  const picked = chat && thread?.id === chat ? chat : undefined
  return (
    <>
      <PageIntro action={<Tabs label="Concierge view" options={VIEWS} value={view === 'test' ? 'test' : 'inbox'} onChange={(v) => setView(v === 'test' ? v : undefined)} />}>
        The assistant answers from the airport records in four languages. It hands over what it cannot answer, and you reply here.
      </PageIntro>
      {view === 'test' ? (
        <AssistantTest />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] 2xl:grid-cols-[minmax(0,2fr)_minmax(0,4fr)_minmax(0,2fr)]">
          <Inbox threads={threads} selected={picked} onPick={setChat} />
          {thread && guest ? (
            <div className={cn('min-w-0', !picked && 'hidden lg:block')}>
              <Thread key={thread.id} thread={thread} guest={guest} onBack={() => setChat()} />
            </div>
          ) : (
            <EmptyState title="No conversations yet">A conversation starts when a guest writes in the app or you send a message.</EmptyState>
          )}
          {guest && (
            <div className={cn('min-w-0 space-y-4 lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 2xl:col-span-1 2xl:block 2xl:space-y-4', !picked && 'hidden lg:grid')}>
              <GuestContext guest={guest} />
              <Card>
                <CardHeader title="What the assistant may do" action={<SimTag>Simulated AI</SimTag>} />
                <ul className="list-disc space-y-1 pl-5 text-sm text-body">
                  <li>Read times, prices and seats from the records.</li>
                  <li>Offer a service. The guest books it on the quotation.</li>
                  <li>Hand immigration, medical and refund questions to a person.</li>
                </ul>
              </Card>
            </div>
          )}
        </div>
      )}
    </>
  )
}
