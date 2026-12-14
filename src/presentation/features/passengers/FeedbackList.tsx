import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Search } from 'lucide-react'
import { FEEDBACK_SOURCES, reviewsWaiting, sourceOf, TOPIC_IDS, topicsOf } from '@/domain/feedback'
import type { Feedback, FeedbackSource } from '@/domain/model'
import { wita } from '@/domain/time'
import { ReasonDialog, RecLink, RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Modal } from '../../ui/Modal'
import { EmptyState } from '../../ui/States'
import { maskedGuest } from './journey'
import { MessageGuest } from './MessageGuest'
import { Rating } from './RequestDialog'

const TONE = { positive: 'success', neutral: 'neutral', negative: 'danger' } as const
export const SENTIMENTS = ['positive', 'neutral', 'negative'] as const
const SOURCES = Object.entries(FEEDBACK_SOURCES) as [FeedbackSource, string][]
const FILTERS = ['q', 'source', 'sentiment', 'topic', 'follow'] as const
const THANKS: Record<Feedback['sentiment'], string> = {
  positive: 'Thank you for your kind words. We shared them with the team.',
  neutral: 'Thank you for telling us. The team lead is looking at it today.',
  negative: 'We are sorry about this. The concierge lead calls you today to put it right.',
}

function FeedbackRow({ f }: { f: Feedback }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [replying, setReplying] = useState(false)
  const guest = state.guests.find((g) => g.id === f.guestId)
  return (
    <li className="rounded-panel bg-raised p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted">{f.id}</span>
        <RecLink id={f.guestId}>{guest ? maskedGuest(guest) : f.guestId}</RecLink>
        <Rating value={f.rating} />
        <span className="ml-auto text-xs text-muted">
          {FEEDBACK_SOURCES[sourceOf(f)]} · {wita(f.at)}
        </span>
      </div>
      <p className="mt-2">“{f.text || 'No comment'}”</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <StatusPill tone={TONE[f.sentiment]} className="capitalize">
          {f.sentiment}
        </StatusPill>
        {topicsOf(f).map((t) => (
          <StatusPill key={t} tone="info">
            {t}
          </StatusPill>
        ))}
        {f.followUp && <StatusPill tone={f.followUp === 'done' ? 'success' : 'warning'}>{f.followUp === 'done' ? 'Recovered' : 'Follow-up open'}</StatusPill>}
      </div>
      {f.reply && (
        <p className="mt-3 border-l-2 border-line-strong pl-3 text-body">
          <span className="text-xs text-muted">Concierge, {wita(f.reply.at)}</span>
          <br />
          {f.reply.text}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!f.reply && (
          <Button size="sm" onClick={() => setReplying(true)}>
            Reply
          </Button>
        )}
        {f.followUp === 'open' && (
          <Button size="sm" variant="solid" onClick={() => act({ type: 'followUpFeedback', feedbackId: f.id }, 'Recovery follow-up done')}>
            Mark recovered
          </Button>
        )}
        {!f.followUp && (
          <Button size="sm" variant="ghost" onClick={() => act({ type: 'openFollowUp', feedbackId: f.id }, 'Follow-up opened')}>
            Open follow-up
          </Button>
        )}
        {f.followUp === 'open' && <MessageGuest guestIds={[f.guestId]} size="sm" />}
        <RoleHint role="concierge" />
      </div>
      <ReasonDialog
        open={replying}
        title={`Reply to ${f.id}`}
        label={sourceOf(f) === 'review' ? 'Public reply, shown under the review' : 'Reply to the guest'}
        confirm="Send reply"
        initial={THANKS[f.sentiment]}
        onClose={() => setReplying(false)}
        onConfirm={(text) => {
          if (act({ type: 'replyFeedback', feedbackId: f.id, text }, 'Reply sent')) setReplying(false)
        }}
      />
    </li>
  )
}

/** A survey answer the desk writes down for a guest. */
function AddSurvey({ onClose }: { onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [guestId, setGuestId] = useState(state.guests[0]?.id ?? '')
  const [rating, setRating] = useState('4')
  const [text, setText] = useState('')
  return (
    <Modal title="Add a survey answer" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'submitFeedback', guestId, rating: Number(rating), text }, 'Feedback recorded')) onClose()
        }}
      >
        <label className="block text-xs font-medium text-muted">
          Guest
          <Select className="mt-1.5 w-full" value={guestId} options={state.guests.map((g) => ({ value: g.id, label: maskedGuest(g) }))} onChange={(e) => setGuestId(e.target.value)} />
        </label>
        <label className="block text-xs font-medium text-muted">
          Rating
          <Select className="mt-1.5 w-full" value={rating} options={['5', '4', '3', '2', '1'].map((r) => ({ value: r, label: `${r} of 5` }))} onChange={(e) => setRating(e.target.value)} />
        </label>
        <label className="block text-xs font-medium text-muted">
          What the guest said
          <textarea rows={3} className={`${areaClass} mt-1.5`} value={text} onChange={(e) => setText(e.target.value)} placeholder="The pickup was late" />
        </label>
        <Button type="submit" variant="accent" className="w-full" disabled={!text.trim()}>
          Save answer
        </Button>
      </form>
    </Modal>
  )
}

export function FeedbackList() {
  const { state } = useDemo()
  const { act } = useAct()
  const [, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const [q = '', setQ] = useParam('q')
  const [source, setSource] = useParam('source')
  const [sentiment, setSentiment] = useParam('sentiment')
  const [topic, setTopic] = useParam('topic')
  const [follow, setFollow] = useParam('follow')
  const found = state.feedback
    .filter((f) => (!sentiment || f.sentiment === sentiment) && (!topic || topicsOf(f).some((t) => t === topic)) && (!follow || f.followUp === follow) && `${f.id} ${f.text} ${state.guests.find((g) => g.id === f.guestId)?.name}`.toLowerCase().includes(q.trim().toLowerCase()))
    .toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const shown = found.filter((f) => !source || sourceOf(f) === source)
  const counts = Object.fromEntries(SOURCES.map(([id]) => [id, found.filter((f) => sourceOf(f) === id).length]))
  const waiting = reviewsWaiting(state)
  // One update: the router does not queue several in a row.
  const clear = () => setParams((p) => new URLSearchParams([...p].filter(([key]) => !FILTERS.some((f) => f === key))), { replace: true })
  return (
    <Card>
      <CardHeader
        title="Feedback and recovery"
        action={
          <span className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => act({ type: 'importReviews' }, 'Public reviews added')}>
              Get public reviews{waiting > 0 && ` (${waiting})`}
            </Button>
            <Button size="sm" variant="solid" onClick={() => setAdding(true)}>
              Add survey answer
            </Button>
          </span>
        }
      />
      {adding && <AddSurvey onClose={() => setAdding(false)} />}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input className="h-10 w-full sm:w-56" icon={<Search aria-hidden className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Guest or words" aria-label="Search feedback" />
        <Select aria-label="Sentiment" value={sentiment ?? ''} options={[{ value: '', label: 'All sentiments' }, ...SENTIMENTS.map((x) => ({ value: x, label: x[0]!.toUpperCase() + x.slice(1) }))]} onChange={(e) => setSentiment(e.target.value)} />
        <Select aria-label="Topic" value={topic ?? ''} options={[{ value: '', label: 'All topics' }, ...TOPIC_IDS.map((x) => ({ value: x, label: x }))]} onChange={(e) => setTopic(e.target.value)} />
        <Select aria-label="Follow-up" value={follow ?? ''} options={[{ value: '', label: 'Any follow-up' }, { value: 'open', label: 'Follow-up open' }, { value: 'done', label: 'Recovered' }]} onChange={(e) => setFollow(e.target.value)} />
      </div>
      <div className="mb-4 flex">
        <FilterChips label="Source" options={SOURCES.map(([value, label]) => ({ value, label }))} value={source as FeedbackSource | undefined} counts={counts} total={found.length} onChange={setSource} />
      </div>
      {shown.length === 0 ? (
        <EmptyState
          title="No feedback matches"
          action={
            <Button size="sm" onClick={clear}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((f) => (
            <FeedbackRow key={f.id} f={f} />
          ))}
        </ul>
      )}
    </Card>
  )
}
