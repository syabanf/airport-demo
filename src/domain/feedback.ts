import type { DemoState, Feedback, FeedbackSource } from './model'
import { sentimentOf } from './rules'
import { fail, type Tx } from './tx'

export const FEEDBACK_SOURCES: Record<FeedbackSource, string> = { survey: 'Survey', app: 'Guest app', review: 'Public review' }
/** Where the morning's feedback came from. Later entries carry their own source. */
const MORNING: Record<string, FeedbackSource> = { 'FB-902': 'app', 'FB-903': 'app', 'FB-904': 'review' }
export const sourceOf = (f: Feedback): FeedbackSource => f.source ?? MORNING[f.id] ?? 'survey'

const TOPICS = {
  Lounge: /\b(lounge|quiet|seat|wifi|wi-fi|shower)/i,
  Transfer: /\b(car|pickup|pick-up|driver|transfer|shuttle|mobil)/i,
  Catering: /\b(catering|food|meal|coffee|menu|makan)/i,
  Staff: /\b(staff|friendly|rude|concierge|officer|petugas)/i,
  Baggage: /\b(bag|bags|baggage|luggage|bagasi|koper)/i,
  Wayfinding: /\b(sign|signs|map|way|door|helipad)/i,
  Speed: /\b(fast|late|slow|wait|waited|long|smooth|terlambat|lama)/i,
} as const
export type Topic = keyof typeof TOPICS
export const TOPIC_IDS = Object.keys(TOPICS) as Topic[]
/** Keyword topics, shown as simulated analysis. */
export const topicsOf = (f: Feedback) => TOPIC_IDS.filter((t) => TOPICS[t].test(f.text))

/** Score from -100 to 100 on the 1 to 5 scale: share of 5s minus share of 1 to 3. Null without answers. */
export const nps = (list: readonly Feedback[]) =>
  list.length ? Math.round(((list.filter((f) => f.rating === 5).length - list.filter((f) => f.rating <= 3).length) / list.length) * 100) : null

/** Public reviews waiting at the review sites. The demo matches each one to a guest alias. */
const REVIEWS: readonly Pick<Feedback, 'guestId' | 'rating' | 'text'>[] = [
  { guestId: 'PAX-009', rating: 4, text: 'Good coffee and a calm lounge before the meeting.' },
  { guestId: 'PAX-012', rating: 2, text: 'The shuttle driver was late and nobody told us.' },
  { guestId: 'PAX-015', rating: 5, text: 'The staff stored our golf bags and brought them to the car.' },
]
export const reviewsWaiting = (s: DemoState) => REVIEWS.filter((r) => !s.feedback.some((f) => f.source === 'review' && f.text === r.text)).length

export function importReviews(tx: Tx) {
  const { s } = tx
  if (reviewsWaiting(s) === 0) fail('conflict', 'No new reviews. All of them are in the list.')
  for (const r of REVIEWS) {
    const sentiment = sentimentOf(r.rating, r.text)
    s.feedback.push({ id: tx.id('FB'), ...r, sentiment, at: s.clock, source: 'review', followUp: sentiment === 'negative' ? 'open' : undefined })
  }
  tx.emit('ReviewsImported', s.feedback.at(-1)!.id, `${REVIEWS.length} public reviews added`, { roles: ['concierge'], title: `${REVIEWS.length} new public reviews`, to: '/passengers/experience?source=review' })
}

export function replyFeedback(tx: Tx, c: { feedbackId: string; text: string }) {
  const f = tx.get(tx.s.feedback, c.feedbackId, 'Feedback')
  if (f.reply) fail('conflict', `${f.id} already has a reply`)
  if (!c.text.trim()) fail('invalid', 'Type a reply')
  f.reply = { at: tx.s.clock, text: c.text.trim() }
  tx.emit('FeedbackReplied', f.id, `Reply to ${f.id} by ${FEEDBACK_SOURCES[sourceOf(f)].toLowerCase()}: ${f.reply.text}`, f.guestId === 'PAX-001' ? { roles: ['guest'], title: 'The concierge answered your feedback', to: '/guest/profile' } : undefined)
}

export function openFollowUp(tx: Tx, c: { feedbackId: string }) {
  const f = tx.get(tx.s.feedback, c.feedbackId, 'Feedback')
  if (f.followUp) fail('conflict', `${f.id} ${f.followUp === 'open' ? 'already has an open follow-up' : 'was followed up'}`)
  f.followUp = 'open'
  tx.emit('FollowUpOpened', f.id, `Follow-up opened for ${f.id}`)
}
