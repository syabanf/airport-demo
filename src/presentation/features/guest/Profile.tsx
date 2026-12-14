import { useState } from 'react'
import { Star } from 'lucide-react'
import { LANGUAGES } from '@/domain/concierge'
import type { Guest, Language } from '@/domain/model'
import { cn } from '@/lib/cn'
import { useAct } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Input, Select } from '../../ui/Field'
import { Switch } from '../../ui/Switch'
import { PhoneCard, Screen } from '../phone'
import { GUEST, useMyJourney } from './useMyJourney'

function Preferences({ guest }: { guest: Guest }) {
  const { act } = useAct()
  const [preference, setPreference] = useState(guest.preference)
  const [language, setLanguage] = useState(guest.language)
  const changed = preference !== guest.preference || language !== guest.language
  return (
    <PhoneCard>
      <p className="text-sm font-semibold">Preferences</p>
      <label className="mt-3 block text-xs font-medium text-muted">
        What we should know
        <Input className="mt-1.5 h-11" value={preference} onChange={(e) => setPreference(e.target.value)} />
      </label>
      <label className="mt-3 block text-xs font-medium text-muted">
        Language
        <Select className="mt-1.5 w-full" value={language} options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} onChange={(e) => setLanguage(e.target.value as Language)} />
      </label>
      <Button variant="solid" className="mt-3 w-full" disabled={!changed} onClick={() => act({ type: 'setPreference', guestId: GUEST, preference, language }, 'Preferences saved')}>
        Save preferences
      </Button>
    </PhoneCard>
  )
}

function Feedback() {
  const { act } = useAct()
  const [rating, setRating] = useState(5)
  const [text, setText] = useState('')
  return (
    <PhoneCard>
      <p className="text-sm font-semibold">How was your service?</p>
      <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => setRating(n)} className="cursor-pointer p-1">
            <Star aria-hidden className={cn('size-6', n <= rating ? 'fill-accent text-accent' : 'text-subtle')} />
          </button>
        ))}
      </div>
      <textarea aria-label="Comment" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Tell us more (optional)" className={cn(areaClass, 'mt-2')} />
      <Button variant="solid" className="mt-3 w-full" onClick={() => act({ type: 'submitFeedback', guestId: GUEST, rating, text }, 'Thank you for your feedback') && setText('')}>
        Send feedback
      </Button>
    </PhoneCard>
  )
}

export function GuestProfile() {
  const { guest } = useMyJourney()
  const { act } = useAct()
  if (!guest) return null
  return (
    <Screen title="Profile" kicker={guest.name} band="ink" back="/guest">
      <PhoneCard>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Biometric One ID</p>
            <p className="mt-0.5 text-xs text-muted">{guest.biometricConsent ? 'On. Simulated: this demo captures and matches no face.' : 'Off. An officer checks your document at the desk.'}</p>
          </div>
          <Switch label="Biometric One ID consent" checked={guest.biometricConsent} onChange={(on) => act({ type: 'setConsent', guestId: GUEST, biometric: on }, on ? 'Consent given' : 'Consent withdrawn')} />
        </div>
        <p className="mt-3 text-xs text-muted">You can withdraw consent at any time. The document check stays open.</p>
      </PhoneCard>
      <Preferences guest={guest} />
      <Feedback />
    </Screen>
  )
}
