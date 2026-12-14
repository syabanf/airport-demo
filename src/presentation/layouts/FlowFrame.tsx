import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, ArrowRight, Check, CircleCheck, Eye, RotateCcw } from 'lucide-react'
import { CHAPTERS, POINTS } from '@/domain/scenario'
import { cn } from '@/lib/cn'
import { useFlow, useGuided } from '../hooks/useFlow'
import { useSpotlight } from '../hooks/useSpotlight'
import { BrandMark } from '../ui/BrandMark'
import { Button } from '../ui/Button'

/** Each chapter with the index of its first point in the whole flow. */
const SECTIONS = CHAPTERS.map((chapter) => ({ ...chapter, from: POINTS.indexOf(chapter.points[0]!) }))

/** Title, narration and button label for the stop on screen. */
function useStop() {
  const { flow } = useFlow()
  if (!flow) return { kicker: 'Bali Exclusive Airport', title: 'A private jet is coming', text: 'It lands here, in Pengambengan, Bali. Press the red button to run the airport.', story: `You will visit ${CHAPTERS.length} parts of the airport, ${POINTS.length} short stops in all. Each stop opens its page and puts a red ring around the part to look at.`, button: 'Start' }
  const point = POINTS[flow.at]
  if (!point) return { kicker: 'Finished', title: 'You ran the whole airport', text: 'The guests are happy, the work is checked and the bill is paid.', story: 'The page shows the totals for this visit. Press Start again to go back to 09:00, or pick a module above.', button: 'Start again' }
  const waiting = point.action && !flow.done
  return { kicker: point.fr, title: point.title, text: point.text, story: point.story, button: waiting ? point.action?.button : 'Next', result: flow.done ? point.action?.result : undefined }
}

function Panel({ onShow }: { onShow: () => void }) {
  const { flow, target, goTo, next, back, leave } = useFlow()
  const stop = useStop()
  const at = flow?.at ?? -1
  const section = SECTIONS.findLast((s) => at >= s.from && at < POINTS.length)
  const finished = at >= POINTS.length

  return (
    <aside aria-label="Guided flow" className="flex shrink-0 flex-col gap-3 border-t border-line bg-card px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] shadow-float lg:w-[320px] 2xl:w-[360px] lg:gap-5 lg:overflow-y-auto lg:border-t-0 lg:border-r lg:p-6 lg:shadow-none">
      <div className="hidden items-center justify-between lg:flex">
        <BrandMark />
        <Button variant="ghost" size="sm" onClick={leave}>
          All screens
        </Button>
      </div>

      <nav aria-label="Modules" className="grid grid-cols-8 gap-1 lg:grid-cols-4 lg:gap-1.5">
        {SECTIONS.map((s) => {
          const passed = at >= s.from + s.points.length
          const current = s === section
          return (
            <button
              key={s.id}
              type="button"
              title={s.name}
              aria-label={`${s.id} ${s.name}${passed ? ', done' : ''}`}
              aria-current={current ? 'step' : undefined}
              onClick={() => goTo({ at: s.from, done: false })}
              className={cn(
                'flex h-9 cursor-pointer items-center justify-center gap-1 rounded-full text-sm font-semibold transition-colors',
                current ? 'bg-invert text-on-invert' : passed ? 'bg-success-soft text-success' : 'bg-control text-muted hover:text-fg',
              )}
            >
              {passed && <Check aria-hidden className="size-3.5" />}
              {s.id}
            </button>
          )
        })}
      </nav>

      {section && (
        <div className="hidden lg:block">
          <p className="text-sm font-semibold">{section.name}</p>
          <ol className="mt-2 space-y-1">
            {section.points.map((p, i) => {
              const index = section.from + i
              const done = index < at || (index === at && flow?.done)
              return (
                <li key={p.title}>
                  <button
                    type="button"
                    aria-current={index === at ? 'step' : undefined}
                    onClick={() => goTo({ at: index, done: false })}
                    className={cn('flex w-full cursor-pointer items-center gap-2 rounded-lg py-0.5 text-left text-sm hover:text-fg', index === at ? 'font-semibold text-fg' : 'text-muted')}
                  >
                    {done ? <CircleCheck aria-hidden className="size-4 shrink-0 text-success" /> : <span aria-hidden className={cn('mx-0.5 size-3 shrink-0 rounded-full border-2', index === at ? 'border-accent' : 'border-line-strong')} />}
                    {p.title}
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      <div aria-live="polite" className="lg:mt-auto">
        <p className="text-xs font-semibold text-muted tabular">
          {stop.kicker}
          {section && ` · ${at - section.from + 1} of ${section.points.length}`}
        </p>
        <h2 className="mt-1 text-xl leading-tight font-bold tracking-tight lg:text-[28px]">{stop.title}</h2>
        {stop.result ? (
          <p className="mt-2 flex items-start gap-2 rounded-panel bg-success-soft p-3 text-sm font-medium text-success lg:text-base">
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
            {stop.result}
          </p>
        ) : (
          <p className="mt-2 text-sm font-medium text-fg lg:text-base">{stop.text}</p>
        )}
        <p className="mt-2 max-h-[4.5rem] overflow-y-auto text-sm text-body lg:max-h-none">{stop.story}</p>
      </div>

      <Button variant="soft" size="sm" className="max-w-full self-start" onClick={onShow}>
        <Eye aria-hidden className="size-4 shrink-0" />
        <span className="truncate">Show me: {target.look}</span>
      </Button>

      <div className="flex items-center gap-2">
        {flow && (
          <Button variant="soft" size="icon-lg" aria-label="Back" onClick={back}>
            <ArrowLeft aria-hidden className="size-5" />
          </Button>
        )}
        <Button variant="accent" className="h-14 min-w-0 flex-1 text-base font-semibold" onClick={next}>
          {finished && <RotateCcw aria-hidden className="size-5" />}
          {stop.button}
          {!finished && <ArrowRight aria-hidden className="size-5" />}
        </Button>
      </div>
      <button type="button" onClick={leave} className="cursor-pointer text-xs text-muted underline lg:hidden">
        All screens
      </button>
    </aside>
  )
}

/** Wraps every screen. While guided, a panel with one main button sits beside the live page (below it on phones) and a ring marks the part it talks about. */
export function FlowFrame() {
  const { flow, guided, target } = useFlow()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const pane = useRef<HTMLDivElement>(null)
  const [shows, setShows] = useState(0)
  const onPage = target.screen.split('?')[0] === pathname
  useSpotlight(pane, guided && onPage ? target.look : undefined, `${flow?.at}-${flow?.done}-${shows}`)

  function show() {
    navigate(target.screen)
    setShows(shows + 1)
  }
  return (
    <div className="flex h-dvh flex-col-reverse bg-canvas lg:flex-row">
      {guided && <Panel onShow={show} />}
      <div ref={pane} className="min-h-0 min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}

/** `/` always opens the console, also after a visit that ended in the guided flow. */
export function Home() {
  const [, setGuided] = useGuided()
  useEffect(() => {
    setGuided(false)
  }, [setGuided])
  return <Navigate to="/overview" replace />
}
