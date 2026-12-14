import { unpaid } from '@/domain/lounge'
import { PageIntro, RoleHint } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tabs } from '../../ui/Tabs'
import { Kitchen } from './Kitchen'
import { Sales } from './Sales'
import { Terminal } from './Terminal'
import { Tickets } from './Tickets'

const VIEWS = { terminal: Terminal, kitchen: Kitchen, tickets: Tickets, sales: Sales }
type View = keyof typeof VIEWS

export function LoungePos() {
  const { state } = useDemo()
  const [tab = 'terminal', setTab] = useParam('tab')
  const view: View = Object.hasOwn(VIEWS, tab) ? (tab as View) : 'terminal'
  const cooking = state.tickets.filter((t) => t.status === 'Sent' || t.status === 'Preparing' || t.status === 'Ready').length
  const open = state.tickets.filter(unpaid).length
  const Body = VIEWS[view]
  return (
    <>
      <PageIntro action={<RoleHint role="concierge" />}>Take an order, follow it in the kitchen, take the payment and print the receipt.</PageIntro>
      <div className="no-scrollbar mb-4 overflow-x-auto">
        <Tabs
          label="Point of sale"
          value={view}
          options={[
            { value: 'terminal', label: 'Terminal' },
            { value: 'kitchen', label: `Kitchen (${cooking})` },
            { value: 'tickets', label: `Orders (${open} open)` },
            { value: 'sales', label: 'Sales' },
          ]}
          onChange={setTab}
        />
      </div>
      <Body />
    </>
  )
}
