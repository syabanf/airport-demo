import type { Stay } from '@/domain/airsideRules'
import { STANDS } from '@/domain/gse'
import { Apron, ParkedJet } from '../../three/Apron'
import { Label } from '../../three/Label'
import { scene } from '../../three/plan'
import { Stage } from '../../three/Stage'

/** The apron at the demo clock: an aircraft on each taken stand, the stand name on the others. */
export default function StandScene({ parked, selected, full, onPick }: { parked: readonly Stay[]; selected?: string; full: boolean; onPick: (flightId: string) => void }) {
  return (
    <Stage label={`3D apron with ${parked.length} aircraft on a stand: ${parked.map((x) => `${x.lead.displayNo} on ${x.lead.stand}`).join(', ')}`} camera={[-1.8, 6.4, 5.4]} target={[-1.4, 0, -1.4]} fit={14} full={full}>
      <Apron />
      {Object.entries(STANDS).map(([name, p]) => {
        const [x, z] = scene(p.x, p.y)
        const stay = parked.find((o) => o.lead.stand === name)
        return stay ? <ParkedJet key={name} stand={name} name={`${stay.lead.displayNo} · ${name}`} selected={stay.lead.id === selected} onPick={() => onPick(stay.lead.id)} /> : <Label key={name} text={`${name} free`} position={[x, 0.1, z]} px={17} />
      })}
    </Stage>
  )
}
