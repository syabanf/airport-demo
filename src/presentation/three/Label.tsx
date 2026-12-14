import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, PerspectiveCamera, SRGBColorSpace, Sprite, Vector3 } from 'three'
import { cssColor } from './cssColor'

/**
 * A text label drawn on a canvas and shown as a sprite that always faces the camera and draws on top.
 * It stays inside the three.js scene, so leaving the page never has to tear down a second React root.
 * `LabelLayout` sizes and places it, so each canvas with labels needs one.
 */
export function Label({ text, position, alert = false, px = 20 }: { text: string; position: [number, number, number]; alert?: boolean; px?: number }) {
  const { texture, aspect } = useMemo(() => {
    const scale = 2
    const font = `600 ${22 * scale}px "DM Sans Variable", system-ui, sans-serif`
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    ctx.font = font
    const w = Math.ceil(ctx.measureText(text).width) + 28 * scale
    const h = 40 * scale
    canvas.width = w
    canvas.height = h
    ctx.font = font
    ctx.fillStyle = alert ? cssColor('--color-accent-strong') : cssColor('--color-card')
    ctx.beginPath()
    ctx.roundRect(0, 0, w, h, 12 * scale)
    ctx.fill()
    ctx.fillStyle = alert ? '#ffffff' : cssColor('--color-fg')
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 14 * scale, h / 2 + scale)
    const t = new CanvasTexture(canvas)
    t.colorSpace = SRGBColorSpace
    return { texture: t, aspect: w / h }
  }, [text, alert])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <sprite position={position} center={[0.5, 0]} renderOrder={10} userData={{ label: { aspect, px, alert } }}>
      <spriteMaterial map={texture} transparent depthWrite={false} depthTest={false} toneMapped={false} />
    </sprite>
  )
}

interface Spot {
  sprite: Sprite
  alert: boolean
  x: number
  y: number
  w: number
  h: number
}
/** A label that has to climb more rows than this hides. Narrow frames have smaller labels and hide sooner. */
const ROWS = 3
const NARROW = { width: 520, rows: 1, scale: 0.85 }
const world = new Vector3()

/** Keeps every label at its height on screen and stacks the ones that would cover each other. */
export function LabelLayout() {
  useFrame(({ camera, size, scene }) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const narrow = size.width < NARROW.width
    const rows = narrow ? NARROW.rows : ROWS
    const spots: Spot[] = []
    scene.traverseVisible((o) => {
      const label = o.userData.label as { aspect: number; px: number; alert: boolean } | undefined
      if (!label || !(o instanceof Sprite)) return
      const px = label.px * (narrow ? NARROW.scale : 1)
      o.getWorldPosition(world)
      const view = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(world)
      const h = (view * px) / size.height
      o.scale.set(h * label.aspect, h, 1)
      world.project(camera)
      spots.push({ sprite: o, alert: label.alert, x: (world.x * size.width) / 2, y: (world.y * size.height) / 2, w: px * label.aspect, h: px })
    })
    // Labels in alert keep their place. The others go from the bottom of the screen up.
    spots.sort((a, b) => Number(b.alert) - Number(a.alert) || a.y - b.y)
    const placed: Spot[] = []
    for (const s of spots) {
      const start = s.y
      let hit: Spot | undefined
      do {
        hit = placed.find((p) => Math.abs(p.x - s.x) < (p.w + s.w) / 2 + 2 && s.y < p.y + p.h + 2 && p.y < s.y + s.h + 2)
        if (hit) s.y = hit.y + hit.h + 3
      } while (hit && s.y - start <= rows * s.h * 1.2)
      s.sprite.material.opacity = hit ? 0 : 1
      s.sprite.center.set(0.5, -(s.y - start) / s.h)
      if (!hit) placed.push(s)
    }
  })
  return null
}
