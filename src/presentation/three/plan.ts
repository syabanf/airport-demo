/** Plans are 100 × 60 units. A scene is 20 × 12, centred. */
export const SCALE = 5
export const scene = (x: number, y: number): [number, number] => [(x - 50) / SCALE, (y - 30) / SCALE]
/** The same place with a height above the ground in scene units. */
export const spot = (x: number, y: number, h: number): [number, number, number] => [(x - 50) / SCALE, h, (y - 30) / SCALE]
