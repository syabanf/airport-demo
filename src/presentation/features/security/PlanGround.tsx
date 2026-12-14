import { Label } from '../../three/Label'
import { Block, CarBody, Paint, Patch, usePal, WHITE } from '../../three/parts'
import { scene, spot } from '../../three/plan'
import { Ground } from '../../three/Stage'

/** The same plan as `PlanMap`, standing up: beach side in front. */
export function PlanGround() {
  const pal = usePal()
  const [, shore] = scene(0, 50)
  const [, runwayZ] = scene(0, 38)
  return (
    <>
      <Ground color={pal.ground} />
      <Patch points={[[-60, shore], [60, shore], [60, 60], [-60, 60]]} color={pal.sea} y={0.01} />
      <Patch points={[[-60, shore - 0.5], [60, shore - 0.5], [60, shore], [-60, shore]]} color="#e6d9b8" y={0.012} opacity={0.8} />
      <Block x={13} y={36} w={74} d={4} h={0.04} color={pal.asphalt} cast={false} />
      {Array.from({ length: 18 }, (_, i) => (
        <Paint key={i} x={-6.6 + i * 0.78} z={runwayZ} w={0.4} d={0.05} color={WHITE} y={0.06} />
      ))}
      <Block x={30} y={24} w={34} d={9} h={0.05} color={pal.concrete} cast={false} />
      <Block x={36} y={14} w={22} d={8} h={1.1} color={pal.glass} opacity={0.75} />
      <Block x={35.4} y={13.4} w={23.2} d={9.2} h={0.1} base={1.1} color={pal.building} />
      <Block x={12} y={24} w={12} d={8} h={0.8} color={pal.building} />
      <Block x={66} y={12} w={22} d={10} h={0.04} color={pal.taxi} cast={false} />
      {Array.from({ length: 10 }, (_, i) => {
        const [x, z] = scene(69 + (i % 5) * 4, 14.6 + Math.floor(i / 5) * 4.8)
        return (
          <group key={i} position={[x, 0.04, z]} rotation={[0, Math.PI / 2, 0]} scale={0.55}>
            <CarBody color={['#8d939b', '#c8ccd2', '#3c4048', '#9fb3c8'][i % 4]!} />
          </group>
        )
      })}
      {([['Terminal', 47, 18, 1.35], ['Apron', 47, 28.5, 0.15], ['Runway', 72, 38, 0.15], ['Car park', 77, 17, 0.45], ['Utility', 18, 28, 0.95], ['Bali Strait', 50, 57, 0.1]] as const).map(([text, x, y, h]) => (
        <Label key={text} text={text} position={spot(x, y, h)} px={17} />
      ))}
    </>
  )
}
