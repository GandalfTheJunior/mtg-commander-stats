const tau = Math.PI * 2
const clamp = (n: number) => Math.min(1, Math.max(0, n))

// Project the seal and the glass bodies into the same local coordinates once per brew.
export function sparks(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!
  const bounds = canvas.getBoundingClientRect()
  if (!bounds.width) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const scale = Math.min(window.devicePixelRatio, 2)
  canvas.width = bounds.width * scale
  canvas.height = bounds.height * scale
  ctx.scale(scale, scale)
  ctx.globalCompositeOperation = 'lighter'
  function center(element: Element) {
    const rect = element.getBoundingClientRect()
    return { x: rect.left + rect.width / 2 - bounds.left, y: rect.top + rect.height / 2 - bounds.top }
  }
  const seal = center(root.parentElement!.querySelector('.alc-target')!)
  const flasks = Array.from(root.querySelectorAll<SVGSVGElement>('.alc-flask'), flask => ({
    ...center(flask), tint: flask.style.getPropertyValue('--light'),
  }))

  return (elapsed: number) => {
    ctx.clearRect(0, 0, bounds.width, bounds.height)
    // Each spark follows its predecessor along a curling path, then orbits the glass.
    flasks.forEach(({ x, y, tint }, i) => {
      const side = i % 2 ? 1 : -1
      for (let j = 0; j < 46; j++) {
        const age = elapsed - j * 6 - (5 - i) * 32
        if (age <= 0) continue
        const fly = clamp(age / 420)
        const orbit = clamp((age - 420) / 480)
        const radius = bounds.width * (.14 + orbit * .025)
        const angle = side * (orbit * tau * 1.25 + .24)
        const curve = Math.sin(fly * Math.PI)
        const scatter = j % 3 === 0 ? 9 : 1
        const px = seal.x + (x - seal.x) * fly + radius * (fly * Math.cos(angle) - side * curve) + scatter * Math.sin(j * 7)
        const py = seal.y + (y - seal.y) * fly + radius * (fly * Math.sin(angle) - curve) + scatter * Math.cos(j * 4)
        const strength = (1 - j / 46) * (1 - orbit)
        ctx.globalAlpha = strength * .7
        ctx.fillStyle = fly < .7 ? '#ffd87a' : tint
        ctx.beginPath()
        ctx.arc(px, py, j ? 1.5 : 3.5, 0, tau)
        ctx.fill()
        if (!j) {
          ctx.globalAlpha = strength * .19
          ctx.beginPath()
          ctx.arc(px, py, 10, 0, tau)
          ctx.fill()
        }
      }
    })
  }
}
