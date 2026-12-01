import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useState } from 'react'
import { useSeatDrag } from './useSeatDrag'

// Minimal list: the hook owns geometry, preview, overlay and landing; GameEditor tests cover the editor.
function Harness({ reduced = false, onCommit }: { reduced?: boolean; onCommit?: (next: string[]) => void; tick?: number }) {
  const [order, setOrder] = useState(['a', 'b', 'c'])
  const [message, announce] = useState('')
  const { attachList, attachSlot, slotStyle, placeholder, grip, overlay } = useSeatDrag({
    // A fresh array on every render, like GameEditor's rows.map(row => row.key).
    order: [...order], busy: false, reduced, announce, onCommit: next => { setOrder(next); onCommit?.(next) },
  })
  return <>
    <ol ref={attachList}>
      {order.map(key => <li key={key} ref={attachSlot(key)} style={slotStyle(key)} data-placeholder={placeholder(key) || undefined}>
        <section data-seat-key={key}><button type="button" {...grip(key)}>{key}</button></section>
      </li>)}
    </ol>
    {overlay}
    <p role="status">{message}</p>
  </>
}

type Effect = { cancel: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; onfinish: (() => void) | null; currentTime: number }
let effects: Effect[]
beforeEach(() => {
  effects = []
  vi.stubGlobal('PointerEvent', class extends MouseEvent { pointerId = 1 })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.setPointerCapture = vi.fn()
  vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(77)
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = (top: number, height: number) => ({ x: 0, y: top, left: 0, top, width: 300, height, right: 300, bottom: top + height, toJSON() {} }) as DOMRect
    if (this.tagName === 'LI') return box([...this.parentElement!.children].indexOf(this) * 112, 100)
    if (this.tagName === 'OL') return box(0, 324)
    return box(0, 0)
  })
})
afterEach(() => { Reflect.deleteProperty(Element.prototype, 'animate'); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const animated = () => Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: vi.fn(() => {
  const effect: Effect = { cancel: vi.fn(), pause: vi.fn(), onfinish: null, currentTime: 0 }
  effects.push(effect)
  return effect
}) })
const overlay = () => document.querySelector('[data-seat-overlay]')
const keys = () => screen.getAllByRole('button').map(button => button.textContent)
function dragAToEnd() {
  const grip = screen.getByRole('button', { name: 'a' })
  fireEvent.pointerDown(grip, { button: 0, clientX: 30, clientY: 30 })
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 300 })
  fireEvent.pointerUp(grip, { clientX: 30, clientY: 300 })
}

test('a valid drop commits at once and keeps one overlay until the measured landing finishes', () => {
  animated()
  render(<Harness />)
  dragAToEnd()
  expect(keys()).toEqual(['b', 'c', 'a'])
  expect(document.querySelectorAll('[data-seat-overlay]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-placeholder]')).toHaveLength(1)
  expect(Element.prototype.animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)' }))
  act(() => effects.at(-1)!.onfinish!())
  expect(overlay()).toBeNull()
  expect(document.querySelector('[data-placeholder]')).toBeNull()
  expect(effects.every(effect => effect.cancel.mock.calls.length === 1)).toBe(true)
})

test('a host re-render during the landing neither restarts it nor starts a second clock', () => {
  animated()
  const { rerender } = render(<Harness />)
  dragAToEnd()
  const animations = vi.mocked(Element.prototype.animate).mock.calls.length
  const frames = vi.mocked(window.requestAnimationFrame).mock.calls.length
  rerender(<Harness tick={1} />)
  rerender(<Harness tick={2} />)
  expect(Element.prototype.animate).toHaveBeenCalledTimes(animations)
  expect(window.requestAnimationFrame).toHaveBeenCalledTimes(frames)
  expect(effects.every(effect => effect.cancel.mock.calls.length === 0)).toBe(true)
  act(() => effects.at(-1)!.onfinish!())
  expect(overlay()).toBeNull()
  expect(effects.every(effect => effect.cancel.mock.calls.length === 1)).toBe(true)
})

test('a reorder from outside during the landing ends it and keeps the new order', () => {
  animated()
  function Outside() {
    const [order, setOrder] = useState(['a', 'b', 'c'])
    const { attachList, attachSlot, slotStyle, grip, overlay: lifted } = useSeatDrag({ order: [...order], busy: false, reduced: false, announce: () => {}, onCommit: setOrder })
    return <><ol ref={attachList}>{order.map(key => <li key={key} ref={attachSlot(key)} style={slotStyle(key)}>
      <section data-seat-key={key}><button type="button" {...grip(key)}>{key}</button></section></li>)}</ol>
      <button type="button" onClick={() => setOrder(current => [...current].reverse())}>reverse</button>{lifted}</>
  }
  render(<Outside />)
  dragAToEnd()
  expect(overlay()).not.toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'reverse' }))
  expect(overlay()).toBeNull()
  expect(screen.getAllByRole('button').slice(0, 3).map(button => button.textContent)).toEqual(['a', 'c', 'b'])
  expect(effects.every(effect => effect.cancel.mock.calls.length === 1 && effect.onfinish === null)).toBe(true)
})

test('reduced motion commits without any landing animation or rotation', () => {
  animated()
  const onCommit = vi.fn()
  render(<Harness reduced onCommit={onCommit} />)
  const grip = screen.getByRole('button', { name: 'a' })
  fireEvent.pointerDown(grip, { button: 0, clientX: 30, clientY: 30 })
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 300 })
  expect((overlay() as HTMLElement).style.transform).toBe('translate(0px, 270px)')
  expect(document.querySelectorAll('li')[1].style.transition).toBe('none')
  fireEvent.pointerUp(grip, { clientX: 30, clientY: 300 })
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(['b', 'c', 'a'])
  expect(Element.prototype.animate).not.toHaveBeenCalled()
  expect(overlay()).toBeNull()
})

test('a live switch to reduced motion ends the landing without reverting the committed order', () => {
  animated()
  const { rerender } = render(<Harness />)
  dragAToEnd()
  expect(overlay()).not.toBeNull()
  rerender(<Harness reduced />)
  expect(overlay()).toBeNull()
  expect(keys()).toEqual(['b', 'c', 'a'])
  expect(effects.every(effect => effect.cancel.mock.calls.length === 1 && effect.onfinish === null)).toBe(true)
})

test.each(['resize', 'hidden', 'unmount', 'new drag'])('a %s during the landing cleans up all effects and keeps the committed order', mode => {
  animated()
  const { unmount } = render(<Harness />)
  dragAToEnd()
  if (mode === 'resize') { vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(2000); fireEvent(window, new Event('resize')) }
  if (mode === 'hidden') fireEvent(document, new Event('visibilitychange'))
  if (mode === 'unmount') unmount()
  if (mode === 'new drag') fireEvent.pointerDown(screen.getByRole('button', { name: 'b' }), { button: 0, clientX: 30, clientY: 30 })
  expect(overlay()).toBeNull()
  expect(effects.every(effect => effect.cancel.mock.calls.length === 1 && effect.onfinish === null)).toBe(true)
  if (mode !== 'unmount') expect(keys()).toEqual(['b', 'c', 'a'])
})

test('the overlay follows the pointer with a slight tilt, the held slot previews its target', () => {
  render(<Harness />)
  const grip = screen.getByRole('button', { name: 'a' })
  fireEvent.pointerDown(grip, { button: 0, clientX: 30, clientY: 30 })
  fireEvent.pointerMove(grip, { clientX: 40, clientY: 125 })
  expect(overlay()).toHaveStyle({ position: 'fixed', left: '0px', top: '0px', width: '300px', height: '100px' })
  expect((overlay() as HTMLElement).style.transform).toBe('translate(10px, 95px) rotate(-1deg)')
  // 5 % into b (top 112 + 5) has been passed: a previews in b's place, b moves up by a's slot.
  const items = document.querySelectorAll('li')
  expect(items[0]).toHaveStyle({ transform: 'translateY(112px)' })
  expect(items[1]).toHaveStyle({ transform: 'translateY(-112px)' })
  expect(items[0].style.transition).toContain('240ms')
  // Scrolling keeps the overlay fixed under the finger and remeasures the preview.
  fireEvent.scroll(window)
  expect((overlay() as HTMLElement).style.transform).toBe('translate(10px, 95px) rotate(-1deg)')
})
