// Shared scene coordinates (viewBox units). HTML overlays use the same units.
export const scene = { width: 360, height: 345 }
export const vialX = [36, 93.6, 151.2, 208.8, 266.4, 324]
export const vial = { top: 34, bottom: 146, capacityTop: 50, capacityBottom: 143, width: 30 }
export const mouth = { x: 180, y: 238, rx: 80, ry: 15 }

/** A liquid ribbon leaping from the cauldron, over the rack and into a vial. */
export function streamPath(x: number) {
  const start = mouth.x + (x - mouth.x) * 0.35
  return `M${start} ${mouth.y - 2}C${start} 140 ${x} -22 ${x} ${vial.top - 2}L${x} ${vial.capacityBottom}`
}
