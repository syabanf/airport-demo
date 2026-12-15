import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Environment, useGLTF } from '@react-three/drei'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Mesh, MeshStandardMaterial, Plane, PMREMGenerator, Vector3, type Material, type Object3D } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { STATUS_TOKEN, type TwinObject } from '../business/twinModel'
import { cssColor } from './cssColor'
import { centre } from './Things'

/**
 * The airport twin modelled in Blender (blender/airport_twin.py), bound to the live records.
 * Every record is a node named by its id with `twin_id` in its extras, in scene units. This component moves
 * aircraft, ground equipment and vehicles to where their record puts them, copies a model of the same kind for a
 * record the file does not hold, hides nodes without a record, paints each `<id>__status` mesh in its status
 * colour, seats lounge guests and parks cars by occupancy. Inside, it takes the terminal's glass and roof, the roof
 * plant, the lounge walls and the aircraft skins away and cuts the cabins open, so the interiors show. The canvas
 * needs `localClippingEnabled` for the cut.
 */
const TWIN_GLB = '/models/airport-twin.glb'

const DOOR_OPEN = (-140 * Math.PI) / 180
/** Tyres sit this far below an aircraft node, so the node stands at alt + 0.2. */
const GEAR = 0.2
/** Records on the terminal roof, hidden with it inside. */
export const ROOFTOP: ReadonlySet<string> = new Set(['AST-PV-001', 'AST-HVAC-001', 'AST-HVAC-002', 'AST-ROOF-001'])
const SKIN = /^Z-TERM__(glass|roof|fascia|mullions)$|__walls$|__shell$/
/** Height of the cabin cut below an aircraft node: about 1.1 m above the cabin floor, under the ceiling. */
const CABIN_CUT = -0.045

const twinIdOf = (o: Object3D | null): string | undefined => {
  for (let at = o; at; at = at.parent) if (at.userData.twin_id) return at.userData.twin_id as string
}

/** Kind of model a record can borrow: aircraft and vehicles share one each, ground equipment one per type. */
const templateKey = (kind: string, label: string) => (kind === 'gse' ? `gse:${label.split('-')[0]}` : kind)

/** Direct children whose name ends in `__<part>_NN`, in file order. */
const parts = (root: Object3D, part: string) => root.children.filter((c) => new RegExp(`__${part}_\\d+$`).test(c.name))

interface Model {
  root: Object3D
  nodes: Map<string, Object3D>
  templates: Map<string, Object3D>
}

function load(source: Object3D): Model {
  const root = source.clone(true)
  const nodes = new Map<string, Object3D>()
  const templates = new Map<string, Object3D>()
  root.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = o.receiveShadow = true
    const id = o.userData.twin_id as string | undefined
    if (!id) return
    nodes.set(id, o)
    const key = templateKey(o.userData.kind as string, (o.userData.label as string) ?? '')
    if (!templates.has(key)) templates.set(key, o)
  })
  return { root, nodes, templates }
}

/** Status meshes share one material per status in the file; each gets its own before it is painted. */
function paint(node: Object3D, colour: string, own: WeakMap<Mesh, Material>) {
  node.traverse((m) => {
    if (!(m instanceof Mesh) || !m.name.endsWith('__status') || !(m.material instanceof MeshStandardMaterial)) return
    if (own.get(m) !== m.material) {
      m.material = m.material.clone()
      own.set(m, m.material)
    }
    const mat = m.material as MeshStandardMaterial
    mat.color.set(colour)
    if (mat.emissive.getHex() !== 0) mat.emissive.set(colour)
  })
}

function bind({ root, nodes, templates }: Model, objects: readonly TwinObject[], own: WeakMap<Mesh, Material>) {
  const byId = new Map(objects.map((o) => [o.id, o]))
  for (const o of objects) {
    if (nodes.has(o.id) || !['aircraft', 'gse', 'vehicle'].includes(o.kind)) continue
    const template = templates.get(templateKey(o.kind, o.label)) ?? (o.kind === 'gse' ? [...templates].find(([k]) => k.startsWith('gse:'))?.[1] : undefined)
    if (!template) continue
    const copy = template.clone(true)
    copy.name = o.id
    copy.userData = { ...template.userData, twin_id: o.id, label: o.label }
    root.add(copy)
    nodes.set(o.id, copy)
  }
  for (const [id, node] of nodes) {
    const o = byId.get(id)
    node.visible = !!o
    if (!o) continue
    const [x, , z] = centre(o)
    if (o.kind === 'aircraft') {
      node.position.set(x, (o.alt ?? 0) + GEAR, z)
      node.rotation.set(0, -(o.rot ?? 0), 0)
      const onStand = o.detail.startsWith('On Stand')
      node.traverse((c) => c.name.endsWith('__door') && (c.rotation.x = onStand ? DOOR_OPEN : 0))
    } else if (o.kind === 'gse' || o.kind === 'vehicle') {
      node.position.set(x, node.position.y, z)
    } else if (o.kind === 'lounge') {
      const guests = parts(node, 'guest')
      const seated = Math.round((o.fill ?? 0) * guests.length)
      guests.forEach((g, i) => g.scale.setScalar(i < seated ? 1 : 0))
    } else if (o.kind === 'slot') {
      const cars = parts(node, 'car_\\w+')
      const parked = o.fill === 1 ? cars.length : o.status === 'Assigned' ? 1 : 0
      cars.forEach((c, i) => (c.visible = i < parked))
    }
    paint(node, o.kind === 'slot' && o.fill === 1 ? '#ffffff' : cssColor(STATUS_TOKEN[o.status]), own)
  }
}

/** Hides what stands between the camera and the interiors. Runs after `bind`, which shows every bound node. */
function reveal({ root, nodes }: Model, inside: boolean, cut: WeakMap<Mesh, Material[]>) {
  root.traverse((o) => SKIN.test(o.name) && (o.visible = !inside))
  for (const id of ROOFTOP) {
    const node = nodes.get(id)
    if (node && inside) node.visible = false
  }
  // Cabins share their materials across aircraft, and each aircraft cuts at its own height.
  for (const node of nodes.values()) {
    if (node.userData.kind !== 'aircraft') continue
    const planes = inside ? [new Plane(new Vector3(0, -1, 0), node.position.y + CABIN_CUT)] : []
    node.traverse((cabin) => {
      if (!cabin.name.endsWith('__cabin')) return
      cabin.traverse((m) => {
        if (!(m instanceof Mesh)) return
        if (!cut.has(m)) {
          const own = [m.material as Material | Material[]].flat().map((x) => x.clone())
          m.material = own.length === 1 ? own[0]! : own
          cut.set(m, own)
        }
        for (const mat of cut.get(m)!) mat.clippingPlanes = planes
      })
    })
  }
}

export function TwinModel({ objects, inside, onSelect }: { objects: readonly TwinObject[]; inside: boolean; onSelect: (id: string) => void }) {
  const { scene: source } = useGLTF(TWIN_GLB)
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  // One copy per canvas: the canvas remounts on a theme change while the loader keeps the file.
  const model = useMemo(() => load(source), [source])
  const own = useRef(new WeakMap<Mesh, Material>())
  const cut = useRef(new WeakMap<Mesh, Material[]>())
  // Neutral studio light from three's RoomEnvironment, so metal and glass reflect without an HDR download.
  const room = useMemo(() => {
    const pmrem = new PMREMGenerator(gl)
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    return texture
  }, [gl])
  useEffect(() => () => room.dispose(), [room])

  useLayoutEffect(() => {
    bind(model, objects, own.current)
    reveal(model, inside, cut.current)
    invalidate()
  }, [model, objects, inside, invalidate])

  const click = (e: ThreeEvent<MouseEvent>) => {
    const id = twinIdOf(e.object)
    if (!id || !objects.find((o) => o.id === id)?.selectable) return
    e.stopPropagation()
    onSelect(id)
  }
  return (
    <>
      <Environment map={room} environmentIntensity={0.5} />
      <primitive object={model.root} onClick={click} />
    </>
  )
}
