import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, CheckCheck, Mic, Play, SendHorizontal } from 'lucide-react'
import { wita } from '@/domain/time'
import { threadOf, unreadFor, type StaffMessage } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Field'
import { useToast } from '../../ui/useToast'

/** Plays the length of a voice note. No sound is stored, the transcript carries the message. */
function VoiceNote({ seconds, text }: { seconds: number; text: string }) {
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setPlaying(false), seconds * 1000)
    return () => clearTimeout(timer)
  }, [playing, seconds])
  return (
    <span className="mb-1 flex items-center gap-2">
      <Button size="icon-sm" variant="card" aria-label={`Play voice note, ${seconds} seconds`} aria-pressed={playing} onClick={() => setPlaying(true)}>
        <Play aria-hidden className="size-3.5" />
      </Button>
      <span aria-hidden className={cn('flex h-6 items-center gap-0.5', playing && 'animate-pulse')}>
        {[...text.slice(0, 18)].map((c, i) => (
          <span key={i} className="w-0.5 rounded-full bg-current" style={{ height: `${25 + (c.charCodeAt(0) % 8) * 10}%` }} />
        ))}
      </span>
      <span className="text-xs tabular">0:{String(seconds).padStart(2, '0')}</span>
    </span>
  )
}

function Bubble({ m, mine }: { m: StaffMessage; mine: boolean }) {
  const Ticks = m.read ? CheckCheck : Check
  return (
    <li className={cn('flex', mine && 'justify-end')}>
      <div className={cn('max-w-[85%] rounded-panel px-3.5 py-2.5 text-sm', mine ? 'bg-info-soft' : 'bg-raised')}>
        {!mine && <p className="text-xs font-semibold text-muted">{m.author}</p>}
        {m.voice && <VoiceNote seconds={m.voice} text={m.text} />}
        <p className="[overflow-wrap:anywhere]">{m.text}</p>
        <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-muted tabular">
          {wita(m.at)}
          {mine && (
            <>
              <Ticks aria-hidden className="size-3.5" /> {m.read ? 'Read' : 'Sent'}
            </>
          )}
        </p>
      </div>
    </li>
  )
}

/** What the simulated microphone hears, one line after the other. */
const SPOKEN = ['I am at the stand now.', 'The work area is clear.', 'I need two more minutes here.', 'Finished here. I go to the next task.']

function PushToTalk({ staffId }: { staffId: string }) {
  const { state } = useDemo()
  const { act } = useAct()
  const toast = useToast()
  const [seconds, setSeconds] = useState<number>()
  const since = useRef(0)
  const recording = seconds !== undefined
  useEffect(() => {
    if (!recording) return
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - since.current) / 1000)), 250)
    return () => clearInterval(timer)
  }, [recording])
  function start() {
    since.current = performance.now()
    setSeconds(0)
  }
  function stop() {
    if (!recording) return
    setSeconds(undefined)
    const length = (performance.now() - since.current) / 1000
    if (length < 0.4) return toast({ title: 'Hold the button while you talk' })
    const spoken = threadOf(state, staffId).filter((m) => m.voice).length
    act({ type: 'sendStaffMessage', text: SPOKEN[spoken % SPOKEN.length]!, voice: Math.min(59, Math.ceil(length)) }, 'Voice note sent')
  }
  return (
    <Button
      variant={recording ? 'accent' : 'solid'}
      className="w-full touch-none select-none"
      aria-pressed={recording}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        start()
      }}
      onPointerUp={stop}
      onPointerCancel={() => setSeconds(undefined)}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && start()}
      onKeyUp={stop}
      onBlur={() => setSeconds(undefined)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Mic aria-hidden className="size-4" /> {recording ? `Recording 0:${String(seconds).padStart(2, '0')}, release to send` : 'Hold to talk (simulated)'}
    </Button>
  )
}

interface ThreadProps {
  staffId: string
  side: StaffMessage['from']
  quick: readonly string[]
  className?: string
}
/** One conversation between a staff member and the operations desk. Opening it marks the other side's messages as read. */
export function Thread({ staffId, side, quick, className }: ThreadProps) {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [text, setText] = useState('')
  const list = useRef<HTMLOListElement>(null)
  const messages = threadOf(state, staffId)
  const unread = unreadFor(state, side, staffId).length
  useEffect(() => {
    if (unread) store.exec({ type: 'readStaffMessages', staffId })
  }, [unread, staffId, store])
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [messages.length, staffId])
  const send = (body: string) => act({ type: 'sendStaffMessage', staffId, text: body }, 'Message sent')
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (send(text)) setText('')
  }
  return (
    <div className="space-y-3">
      {messages.length === 0 ? (
        <p className="rounded-panel bg-raised p-4 text-sm text-muted">No messages yet. Write the first one below.</p>
      ) : (
        <ol ref={list} aria-label="Messages" className={cn('space-y-2 overflow-y-auto', className)}>
          {messages.map((m) => (
            <Bubble key={m.id} m={m} mine={m.from === side} />
          ))}
        </ol>
      )}
      <div role="group" aria-label="Quick replies" className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {quick.map((q) => (
          <Button key={q} size="sm" onClick={() => send(q)}>
            {q}
          </Button>
        ))}
      </div>
      <form onSubmit={onSubmit}>
        <Input
          aria-label="Message"
          placeholder="Type a message"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          trailing={
            <Button type="submit" variant="solid" size="icon-sm" aria-label="Send" disabled={!text.trim()}>
              <SendHorizontal aria-hidden className="size-4" />
            </Button>
          }
        />
      </form>
      {side === 'staff' && <PushToTalk staffId={staffId} />}
    </div>
  )
}
