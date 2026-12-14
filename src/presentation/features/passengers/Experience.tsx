import { useState } from 'react'
import { nps, TOPIC_IDS, topicsOf } from '@/domain/feedback'
import { CSAT } from '@/domain/samples'
import { ratioText } from '@/lib/format'
import { Kpi, KpiRow, PageIntro, SimTag } from '../../business/parts'
import { Donut } from '../../charts/Donut'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { BarList } from '../../ui/BarList'
import { Card, CardHeader } from '../../ui/Card'
import { Crowd } from './Crowd'
import { FeedbackList, SENTIMENTS } from './FeedbackList'

const COLOR = { positive: seriesColor(2), neutral: seriesColor(0), negative: seriesColor(1) }

function Sentiment() {
  const { state } = useDemo()
  const [picked, setPicked] = useParam('sentiment')
  const [hover, setHover] = useState<string | null>(null)
  return (
    <Card>
      <CardHeader title="Feedback sentiment" action={<SimTag>Simulated analysis</SimTag>} />
      <Donut
        label="Feedback by sentiment"
        slices={SENTIMENTS.map((id) => ({ id, label: id[0]!.toUpperCase() + id.slice(1), value: state.feedback.filter((f) => f.sentiment === id).length, color: COLOR[id] }))}
        active={hover ?? picked ?? null}
        onActive={setHover}
        onPick={(id) => setPicked(picked === id ? undefined : id)}
        size={180}
        className="mx-auto"
      >
        <span className="text-[28px] font-medium tabular">{state.feedback.length}</span>
        <span className="text-xs text-muted">answers</span>
      </Donut>
      <h3 className="mt-5 mb-2 text-sm font-semibold">Topics</h3>
      <BarList
        items={TOPIC_IDS.map((t) => {
          const about = state.feedback.filter((f) => topicsOf(f).includes(t))
          return { key: t, label: t, value: about.length, text: about.length ? `${about.length}, rated ${(about.reduce((n, f) => n + f.rating, 0) / about.length).toFixed(1)}` : 'none', alert: about.some((f) => f.sentiment === 'negative'), to: `/passengers/experience?topic=${t}` }
        }).toSorted((a, b) => b.value - a.value)}
      />
      <h3 className="mt-5 mb-2 text-sm font-semibold">Weekly satisfaction</h3>
      <LineChart label="Weekly satisfaction, sample ratings" labels={CSAT.weeks} height={140} max={5} format={(v) => `${v.toFixed(1)} of 5`} series={[{ id: 'csat', label: 'Rating', values: CSAT.score, color: seriesColor(2), area: true }]} />
    </Card>
  )
}

export function Experience() {
  const { state } = useDemo()
  const all = state.feedback
  const follow = all.filter((f) => f.followUp)
  const score = nps(all)
  const recovering = follow.filter((f) => f.followUp === 'open').length
  return (
    <>
      <PageIntro>See where guests will wait, decide on an extra desk, and answer what guests say.</PageIntro>
      <KpiRow>
        <Kpi label="NPS" value={score === null ? 'No data' : score > 0 ? `+${score}` : score} basis="Share of 5 ratings minus share of 1 to 3 ratings" to="/passengers/experience" />
        <Kpi label="Average rating" value={all.length ? (all.reduce((t, f) => t + f.rating, 0) / all.length).toFixed(1) : 'No data'} sub={`${all.length} answers`} basis="All feedback today, 1 to 5" to="/passengers/experience" />
        <Kpi label="Follow-ups open" value={recovering} tone={recovering ? 'danger' : undefined} basis="Feedback that waits for a person" to="/passengers/experience?follow=open" />
        <Kpi label="Recovered" value={follow.length ? ratioText(follow.length - recovering, follow.length) : 'None yet'} basis="Follow-ups done / follow-ups opened" to="/passengers/experience?follow=done" />
      </KpiRow>
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Crowd />
        <Sentiment />
      </div>
      <FeedbackList />
    </>
  )
}
