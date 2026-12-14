import { EV_BAYS } from '@/domain/parking'
import type { ParkingSlot } from '@/domain/model'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, CarBody, Frame, Paint, Pick, usePal, WHITE } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'

const PAINTS = ['#8d939b', '#c8ccd2', '#3c4048', '#9fb3c8', '#7a2e2e']
const PER_ROW = 10
const WIDE = 1.45
const ROW_GAP = 3.5

/** The car park: a car in each occupied bay, blue paint on a reserved one, a post at each charger. */
export default function BayScene({ bays, charging, selected, full, onPick }: { bays: readonly ParkingSlot[]; charging: readonly string[]; selected?: string; full: boolean; onPick: (id: string) => void }) {
  const pal = usePal()
  return (
    <Stage label={`3D car park with ${bays.length} bays, ${bays.filter((b) => b.status === 'occupied').length} occupied.`} camera={[0, 11, 10.5]} target={[0, 0, 0.3]} fit={22} full={full}>
      <Ground color={pal.ground} />
      <Box size={[17, 0.04, 11.4]} at={[0, 0, 0]} color={pal.asphalt} cast={false} />
      {bays.map((bay, i) => {
        const row = Math.floor(i / PER_ROW)
        const x = ((i % PER_ROW) - 4.5) * WIDE
        const z = (row - 1) * ROW_GAP
        const taken = bay.status === 'occupied'
        const paint = bay.status === 'reserved' ? cssColor('--color-info') : cssColor('--color-success')
        return (
          <group key={bay.id}>
            {i % PER_ROW === 0 && <Label text={`Zone ${bay.zone}`} position={[-7.9, 0.1, z]} />}
            <Pick position={[x, 0, z]} onPick={() => onPick(bay.id)}>
              <Paint x={0} z={0} w={WIDE - 0.12} d={2.2} color={taken ? pal.taxi : paint} opacity={taken ? 1 : 0.55} y={0.03} />
              <Paint x={-WIDE / 2} z={0} w={0.05} d={2.2} color={WHITE} y={0.035} />
              <Paint x={WIDE / 2} z={0} w={0.05} d={2.2} color={WHITE} y={0.035} />
              {taken && (
                <group rotation={[0, i % 3 ? -Math.PI / 2 : Math.PI / 2, 0]} scale={1.75} position={[0, 0.02, 0]}>
                  <CarBody color={PAINTS[(i * 7) % PAINTS.length]!} />
                </group>
              )}
              {EV_BAYS.includes(bay.id) && (
                <>
                  <Box size={[0.2, 0.7, 0.14]} at={[0, 0.35, -1.22]} color={pal.building} />
                  <Box size={[0.14, 0.16, 0.02]} at={[0, 0.52, -1.14]} color={cssColor(charging.includes(bay.id) ? '--color-success' : '--color-subtle')} />
                </>
              )}
              {selected === bay.id && <Frame at={[0, 0.5, 0]} size={[WIDE - 0.1, 1, 2.2]} color={cssColor('--color-accent')} />}
              <Label text={bay.id.slice(3)} position={[0, taken ? 0.95 : 0.1, taken ? 0 : 0.3]} alert={selected === bay.id} px={17} />
            </Pick>
          </group>
        )
      })}
      <Box size={[0.3, 0.8, 0.3]} at={[8, 0.4, 4.6]} color={pal.building} />
      <Box size={[0.08, 0.08, 2.2]} at={[8, 0.75, 3.4]} color={cssColor('--color-accent')} />
      <Label text="Gate" position={[8, 1, 4.6]} px={17} />
    </Stage>
  )
}
