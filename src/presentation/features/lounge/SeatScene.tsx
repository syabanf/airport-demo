import type { Lounge, Reservation } from '@/domain/model'
import type { Seat } from '@/domain/lounge'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, Person, Pick, usePal } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'

const WOOD = '#a77b52'
const COLUMNS = 4

function Chair({ color }: { color: string }) {
  return (
    <>
      <Box size={[0.62, 0.2, 0.6]} at={[0, 0.2, 0]} color={color} />
      <Box size={[0.62, 0.52, 0.14]} at={[0, 0.42, -0.28]} color={color} />
      {[-0.32, 0.32].map((x) => (
        <Box key={x} size={[0.12, 0.3, 0.6]} at={[x, 0.3, 0]} color={color} />
      ))}
    </>
  )
}

interface SeatSceneProps {
  lounge: Lounge
  seats: readonly Seat[]
  full: boolean
  onBooking: (r: Reservation) => void
  onFree: () => void
}

/** The lounge floor. A figure sits in each taken chair. */
export default function SeatScene({ lounge, seats, full, onBooking, onFree }: SeatSceneProps) {
  const pal = usePal()
  const rows = Math.ceil(seats.length / COLUMNS)
  const depth = rows * 1.45 + 1.4
  const tone: Record<Seat['state'], string> = { free: pal.building, taken: '#39424f', blocked: cssColor('--color-subtle') }
  return (
    <Stage label={`3D floor of ${lounge.name}. ${seats.filter((s) => s.state === 'taken').length} of ${seats.length} seats taken.`} camera={[0, 6.2, depth / 2 + 4.6]} target={[0, 0.2, -0.1]} fit={9.8} full={full}>
      <Ground color={pal.sky} y={-0.06} />
      <Box size={[8.6, 0.08, depth]} at={[0, -0.02, 0]} color={pal.concrete} cast={false} />
      <Box size={[7.6, 0.02, depth - 1.5]} at={[0, 0.03, 0.4]} color={cssColor('--color-control')} cast={false} />
      <Box size={[8.6, 1.5, 0.08]} at={[0, 0.75, -depth / 2]} color={pal.glass} opacity={0.45} />
      {[-4.3, 4.3].map((x) => (
        <Box key={x} size={[0.08, 1.5, depth]} at={[x, 0.75, 0]} color={pal.glass} opacity={0.25} cast={false} />
      ))}
      <Box size={[4.4, 0.62, 0.4]} at={[-1.2, 0.31, -depth / 2 + 0.4]} color={WOOD} />
      <Box size={[4.5, 0.05, 0.5]} at={[-1.2, 0.64, -depth / 2 + 0.4]} color={pal.building} />
      {[-0.4, 0, 0.4].map((x) => (
        <mesh key={x} position={[x - 2, 0.8, -depth / 2 + 0.4]} castShadow>
          <cylinderGeometry args={[0.04, 0.06, 0.28, 10]} />
          <meshStandardMaterial color="#2f6b4f" />
        </mesh>
      ))}
      {([[3.9, -depth / 2 + 0.5], [3.9, depth / 2 - 0.5], [-3.9, depth / 2 - 0.5]] as const).map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <Box size={[0.3, 0.3, 0.3]} at={[0, 0.15, 0]} color={pal.wall} />
          <mesh position={[0, 0.62, 0]} castShadow>
            <icosahedronGeometry args={[0.34, 1]} />
            <meshStandardMaterial color="#3d7a5a" flatShading />
          </mesh>
        </group>
      ))}
      {seats.map((seat, i) => {
        const x = ((i % COLUMNS) - 1.5) * 1.95
        const z = Math.floor(i / COLUMNS) * 1.45 - depth / 2 + 1.6
        const guest = seat.booking
        return (
          <Pick key={seat.name} position={[x, 0.03, z]} onPick={seat.state === 'blocked' ? undefined : () => (guest ? onBooking(guest) : onFree())}>
            <Chair color={tone[seat.state]} />
            {guest && <Person at={[0, 0.26, 0.02]} color={cssColor('--color-accent')} h={0.72} />}
            <mesh position={[0.66, 0.2, 0.1]} castShadow>
              <cylinderGeometry args={[0.2, 0.06, 0.4, 18]} />
              <meshStandardMaterial color={WOOD} />
            </mesh>
            <Label text={guest ? `${seat.name} ${guest.guestName}` : seat.name} position={[0, guest ? 1.05 : 0.8, 0]} px={18} />
          </Pick>
        )
      })}
    </Stage>
  )
}
