import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Astrolabe } from './Astrolabe'
import { sample } from './samples'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function clock() {
  const callbacks = new Map<number, FrameRequestCallback>()
  let id = 0,
    now = 0
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    callbacks.set(++id, fn)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (key: number) => callbacks.delete(key))
  function advance(ms: number) {
    const end = now + ms
    while (now < end) {
      now = Math.min(now + 20, end)
      const pending = [...callbacks.values()]
      callbacks.clear()
      for (const cb of pending) cb(now)
    }
  }
  return { advance, callbacks }
}
const choose = (size: number) => fireEvent.click(screen.getByLabelText(size + ' Spieler'))
function fixture() {
  const vibration = vi.fn<(time: number) => boolean>(() => true)
  Object.defineProperty(navigator, 'vibrate', { value: vibration, configurable: true })
  const timer = clock()
  const view = render(<Astrolabe />)
  fireEvent.click(screen.getByLabelText('Kurzer Vibrationsimpuls'))
  const cars = [...view.container.querySelectorAll<HTMLElement>('.car')]
  function radius(i: number) {
    return -3.6 * parseFloat(cars[i].querySelector<HTMLElement>('.carriage')!.style.transform.slice(11))
  }
  function geometry(n: number, phase = 0) {
    if (!phase) {
      expect(view.container.querySelector('.detent')).toHaveStyle({ transform: 'translateX(' + (n - 2) * 100 + '%)' })
    }
    cars.forEach((car, i) => {
      const button = car.querySelector('button')!
      if (i < n && !(phase > 0 && i === n - 1)) {
        expect(radius(i)).toBeCloseTo(139)
        const angle = (i * 360) / n
        expect(car.style.transform).toBe('rotate(' + angle + 'deg)')
        expect(button.style.transform).toBe('rotate(' + -angle + 'deg)')
      } else if (phase < 0 && i === n) {
        expect(radius(i)).toBeCloseTo(139)
        expect(car.style.transform).toBe('rotate(' + (360 - 180 / n) + 'deg)')
      } else expect(radius(i)).toBeCloseTo(54)
    })
  }
  return {
    ...view,
    ...timer,
    cars,
    geometry,
    radius,
    pulses: () => vibration.mock.calls.filter((call) => Number(call.at(0)) > 0).length,
  }
}
afterEach(() => {
  Reflect.deleteProperty(navigator, 'vibrate')
})

test.each([2, 3, 4, 5, 6])('changes from %i alternate redistribution and one stroke per catch', (from) => {
  const { geometry, advance, callbacks, pulses, cars, radius } = fixture()
  let current = 2

  for (let to = 2; to <= 6; to++) {
    if (from === to) continue
    if (current !== from) {
      choose(from)
      advance(1800)
    }
    geometry(from)
    fireEvent.click(cars[from - 1].querySelector('button')!)
    const before = pulses()
    choose(to)
    expect(screen.getByRole('status')).toHaveTextContent('Platz ' + Math.min(from, to))
    advance(20) // First frame starts the bounded clock.
    const direction = Math.sign(to - from)
    for (let next = from + direction; next !== to + direction; next += direction) {
      advance(220)
      geometry(next, direction)
      advance(100)
      const moving = radius(direction > 0 ? next - 1 : next)
      expect(moving).toBeGreaterThan(54)
      expect(moving).toBeLessThan(139)
      expect(pulses() - before).toBe(Math.abs(next - from) - 1)
      advance(120)
      expect(pulses() - before).toBe(Math.abs(next - from))
      geometry(next)
    }
    expect(callbacks.size).toBe(0)
    expect(document.querySelector('.astrolabe.moving')).toBeNull()
    expect(cars.filter((c) => !c.querySelector('button')!.disabled)).toHaveLength(to)
    current = to
  }
})

test('the selected hub changes immediately while adjacent gears counter-rotate through each catch', () => {
  const { container, advance, pulses, geometry } = fixture()
  const gears = [...container.querySelectorAll<SVGGElement>('.choose [data-ratio]')]
  const angles = () => gears.map((g) => parseFloat(g.style.transform.slice(7)))
  expect(angles()).toEqual([-90, 90, -90, 90, -90])
  choose(6)
  expect(screen.getByLabelText('6 Spieler')).toHaveAttribute('aria-pressed', 'true')
  expect(container.querySelector('.astrolabe.moving')).not.toBeNull()
  advance(120)
  const [first, second] = angles()
  expect(first).toBeGreaterThan(-90)
  expect(first).toBeLessThan(-45)
  expect(second).toBeCloseTo(-first)
  expect(pulses()).toBe(0)
  advance(340)
  geometry(3)
  expect(angles()).toEqual([-45, 45, -45, 45, -45])
  expect(pulses()).toBe(1)
  advance(1320)
  geometry(6)
  expect(pulses()).toBe(4)
})

test.each([780, 820, 860])('retargeting while adding seat four at %i ms preserves the stroke and its single click', (time) => {
  const { advance, cars, pulses, geometry, radius, callbacks } = fixture()
  choose(6)
  advance(time)
  const before = radius(3)
  choose(5)
  advance(40)
  expect(cars[1].style.transform).toBe('rotate(90deg)')
  if (time === 780) expect(radius(3)).toBeGreaterThan(before)
  advance(900 - time - 40)
  geometry(4)
  expect(pulses()).toBe(2)
  advance(440)
  geometry(5)
  expect(pulses()).toBe(3)
  expect(callbacks.size).toBe(0)
})

test('retargeting while removing seat six continues its stroke without another turn', () => {
  const { advance, cars, pulses, geometry, radius } = fixture()
  choose(6)
  advance(1780)
  choose(2)
  advance(340)
  const before = radius(5)
  choose(4)
  advance(40)
  expect(radius(5)).toBeLessThan(before)
  expect(cars[1].style.transform).toBe('rotate(72deg)')
  advance(520)
  geometry(4)
  expect(pulses()).toBe(6)
})

test('a new choice reverses from the visible pose, without replaying stale catches', () => {
  const { advance, cars, pulses, geometry, callbacks, unmount } = fixture()
  choose(6)
  advance(20 + 440 + 320)
  const before = cars.map((c) => c.innerHTML)
  choose(6)
  expect(callbacks.size).toBe(1)
  expect(cars.map((c) => c.innerHTML)).toEqual(before)
  const slider = cars[3].querySelector<HTMLElement>('.carriage')!
  const position = slider.style.transform
  choose(3)
  expect(slider.style.transform).toBe(position)
  expect(cars[3].textContent).toBe('4')
  advance(1800)
  geometry(3)
  expect(pulses()).toBe(2)
  choose(6)
  advance(200)
  unmount()
  expect(callbacks.size).toBe(0)
  expect(document.querySelector('.astrolabe.moving')).toBeNull()
})

test('reduced motion and hiding the page finish immediately and silently', () => {
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => media)
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const { advance, geometry, pulses, callbacks } = fixture()
  choose(6)
  advance(200)
  media.matches = true
  act(() => {
    media.dispatchEvent(new Event('change'))
  })
  geometry(6)
  choose(4)
  geometry(4)
  media.matches = false
  choose(2)
  advance(200)
  hidden.mockReturnValue(true)
  fireEvent(document, new Event('visibilitychange'))
  geometry(2)
  expect(callbacks.size).toBe(0)
  expect(document.querySelector('.astrolabe.moving')).toBeNull()
  expect(pulses()).toBe(0)
})

test('samples use the same recent games for totals, rates and winners', () => {
  expect(sample(4).games).toEqual(Array.from('14234124134214312444', Number))
  expect(sample(6).games).toContain(0)
  expect(sample(5).games).toHaveLength(12)
  expect(sample(5).seats[2]).toEqual({ wins: 0, rate: '0', winners: [] })
  for (const n of [2, 3, 4, 5, 6]) {
    const { seats, games } = sample(n)
    seats.forEach(({ wins, rate, winners }, i) => {
      expect(wins).toBe(games.filter((w) => w === i + 1).length)
      expect(winners.reduce((sum, [, count]) => sum + count, 0)).toBe(wins)
      expect(Number(rate.replace(',', '.'))).toBeCloseTo((wins * 100) / games.length, 2)
    })
  }
})

test('tuning is optional and resettable when feedback APIs are missing', () => {
  vi.stubGlobal('AudioContext', undefined)
  render(<Astrolabe />)
  expect(screen.getByText(/Vibration ist/)).toBeInTheDocument()
  expect(screen.getByText(/Ton ist/)).toBeInTheDocument()
  fireEvent.click(screen.getByText(/Mechanik einstellen/))
  fireEvent.change(screen.getByLabelText('Drehung'), { target: { value: '300' } })
  expect(screen.getByText('520 ms pro Platz')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Auf Standard zurücksetzen'))
  expect(screen.getByText('440 ms pro Platz')).toBeInTheDocument()
})

test('sound is opt-in and follows catches independently of vibration', () => {
  const start = vi.fn(),
    stop = vi.fn(),
    close = vi.fn()
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 48000
      state = 'running'
      createBuffer() {
        return { getChannelData: () => new Float32Array(512) }
      }
      createGain() {
        return { connect: vi.fn(), gain: { value: 0 } }
      }
      createBufferSource() {
        return { start, stop, connect: vi.fn() }
      }
      resume() {
        return Promise.resolve()
      }
      close = close
    },
  )
  const { advance } = clock()
  const { unmount } = render(<Astrolabe />)
  choose(3)
  advance(500)
  expect(start).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('Mechanisches Klicken'))
  choose(5)
  advance(900)
  expect(start).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByText('Auf Standard zurücksetzen'))
  expect(stop).toHaveBeenCalled()
  expect(screen.getByLabelText('Mechanisches Klicken')).not.toBeChecked()
  unmount()
  expect(close).toHaveBeenCalledOnce()
})

test('denied vibration cannot interrupt the remaining steps', () => {
  const { geometry, advance } = fixture()
  vi.mocked(navigator.vibrate).mockImplementation(() => {
    throw new Error('Vibration denied')
  })
  choose(5)
  act(() => advance(1400))
  geometry(5)
  expect(screen.getByText(/Vibration ist/)).toBeInTheDocument()
})
