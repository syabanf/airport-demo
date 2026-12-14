import { useState } from 'react'
import { LANGUAGES } from '@/domain/concierge'
import type { Guest, Language } from '@/domain/model'
import { RoleHint } from '../../business/parts'
import { useAct } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Field'
import { maskedGuest } from './journey'
import { GuestPosition } from './GuestPosition'
import { MessageGuest } from './MessageGuest'

const OPTIONS = Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))

/** One guest: preference, language and a message button. */
export function GuestPreferences({ guest }: { guest: Guest }) {
  const { act } = useAct()
  const [preference, setPreference] = useState(guest.preference)
  const [language, setLanguage] = useState<Language>(guest.language)
  const changed = preference !== guest.preference || language !== guest.language
  return (
    <li className="rounded-panel bg-raised p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          {maskedGuest(guest)} <span className="text-xs text-muted">· {guest.tier}</span>
        </p>
        <MessageGuest guestIds={[guest.id]} label="Message" size="sm" />
      </div>
      <GuestPosition guest={guest} />
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          act({ type: 'setPreference', guestId: guest.id, preference, language }, `${guest.name} updated`)
        }}
      >
        <label className="block text-xs font-medium text-muted">
          Preference
          <Input tone="card" className="mt-1.5 h-10 w-full" value={preference} maxLength={120} onChange={(e) => setPreference(e.target.value)} />
        </label>
        <label className="block text-xs font-medium text-muted">
          Language for messages
          <Select tone="card" className="mt-1.5 w-full" value={language} options={OPTIONS} onChange={(e) => setLanguage(e.target.value as Language)} />
        </label>
        <div className="flex items-center justify-end gap-2">
          <RoleHint role="concierge" />
          <Button type="submit" size="sm" variant="solid" disabled={!changed}>
            Save
          </Button>
        </div>
      </form>
    </li>
  )
}
