import { RUNWAY, type Finding, type Sighting, type Zone } from '@/domain/airsideRules'

/** The runway drawing is 1000 × 260. The strip starts at 60 and is 880 wide for its 2,000 m. */
export const mapX = (distanceM: number) => 60 + (distanceM / RUNWAY.lengthM) * 880
/** Offsets are drawn six times wider than the distance, otherwise all objects sit on one line. */
export const mapY = (offsetM: number) => 116 - offsetM * 2.6
const ZONE_SPOT: Record<Zone, readonly [x: number, y: number]> = { 'Threshold 10': [80, 116], 'Touchdown zone': [220, 116], 'Runway middle': [500, 116], 'Threshold 28': [920, 116], 'Coastal edge': [640, 34], Apron: [420, 222] }

export interface RunwayMapProps {
  findings: readonly Finding[]
  sightings: readonly Sighting[]
  held: boolean
  selected?: string
  onPick: (id: string) => void
}
export const placeSightings = (sightings: readonly Sighting[]) =>
  sightings.map((x, n) => {
    const [left, top] = ZONE_SPOT[x.zone]
    return { x, left: left + sightings.slice(0, n).filter((o) => o.zone === x.zone).length * 38, top }
  })
