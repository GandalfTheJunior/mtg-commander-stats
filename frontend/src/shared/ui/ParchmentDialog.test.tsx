import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { animateDialogs } from '../../test/motion'
import Button from '@mui/material/Button'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import { CLOSE_DURATION, CLOSED_HOLD, DialogSeal, DialogSealActions, INK_FADE, ROLL_UP_DURATION, ROLL_UP_EASING, ParchmentDialog, PREPARE_LIMIT, TRAVEL_DURATION } from './ParchmentDialog'
import { useRetained } from './useRetained'
import { holdClosed, inkIn, inkOut, paintUp, sealOff, sheetDown, sheetUp, vanish, waitPrepared } from './parchmentUnroll'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { parchmentTheme } from '../../theme/theme'

const original = window.matchMedia
// #509: these tests drive the opening phases, which follow the Web Animations API.
beforeEach(animateDialogs)
afterEach(() => { window.matchMedia = original; vi.useRealTimers() })

function reduceMotion() {
  window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
}

/** #509: the content of a sheet, every element beside its roll. */
const ink = (sheet: Element) => Array.from(sheet.children).filter(child => !child.hasAttribute('data-roll-track'))
const phase = (sheet: Element) => sheet.getAttribute('data-phase')
/** A CSS animation that has ended, as a browser reports it on its document timeline. */
function ended(element: Element, animation: { name: string }) {
  const event = new Event('animationend', { bubbles: true })
  Object.defineProperty(event, 'animationName', { value: animation.name })
  act(() => { element.dispatchEvent(event) })
}
/** The closed roll's hold has been on screen, so the blank sheet starts to travel. */
function startTravel(sheet: Element) {
  ended(sheet, holdClosed)
  expect(phase(sheet)).toBe('travel')
}
/** The sheet's travel and then the content fade report their ends: the content rests. */
function settle(sheet: Element) {
  startTravel(sheet)
  ended(sheet, sheetUp)
  ended(ink(sheet)[0], inkIn)
  expect(phase(sheet)).toBe('open')
}

function Sample({ open = true, onClose = () => {}, onExited, onEntered }: { open?: boolean; onClose?: () => void; onExited?: () => void; onEntered?: () => void }) {
  return <AppThemeProvider>
    <main><Button>Page action</Button></main>
    <ParchmentDialog open={open} onClose={onClose} onExited={onExited} onEntered={onEntered} aria-labelledby="sample-title" aria-describedby="sample-body">
      <DialogTitle id="sample-title">Spieler einladen</DialogTitle>
      <DialogContent><p id="sample-body">Body text</p><Button>Link kopieren</Button></DialogContent>
    </ParchmentDialog>
  </AppThemeProvider>
}

test('the dialog is named, described and written in dark ink from the moment it opens (#456)', () => {
  render(<Sample />)
  const dialog = screen.getByRole('dialog', { name: 'Spieler einladen' })
  expect(dialog).toHaveAccessibleDescription('Body text')
  expect(dialog.contains(document.activeElement)).toBe(true)
  expect(screen.getByText('Spieler einladen')).toHaveStyle({ color: parchmentTheme.palette.text.primary })
})

test('Escape and the backdrop close the dialog (#456)', () => {
  const onClose = vi.fn()
  render(<Sample onClose={onClose} />)
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  const backdrop = document.querySelector('.MuiDialog-container')!
  fireEvent.mouseDown(backdrop)
  fireEvent.click(backdrop)
  expect(onClose.mock.calls.map(call => call[1])).toEqual(['escapeKeyDown', 'backdropClick'])
})

test('each opening shows a closed roll, unrolls the blank sheet and only then fades in the content (#509)', () => {
  vi.useFakeTimers()
  render(<Sample />)
  const sheet = screen.getByRole('dialog')
  const roll = sheet.querySelector('[data-parchment-roll]')!
  expect(roll).toHaveAttribute('aria-hidden', 'true')
  // Closed: the roll waits at the bottom while the backdrop dims; nothing moves and no ink shows. #543: it rides on
  // the sheet's bottom edge and never animates itself, so it cannot leave the paper edge.
  expect(phase(sheet)).toBe('closed')
  expect(roll).toHaveStyle({ top: 'calc(100% - 11px)', height: '18px' })
  expect(getComputedStyle(sheet).animation).toContain(`${CLOSED_HOLD}ms`)
  for (const element of ink(sheet)) expect(element).toHaveStyle({ opacity: '0', pointerEvents: 'none' })
  // The hold ends with its animation, which starts once the browser renders the closed roll.
  act(() => { vi.advanceTimersByTime(CLOSED_HOLD + 50) })
  expect(phase(sheet)).toBe('closed')
  ended(sheet, holdClosed)
  // Travel and settle: the blank sheet unrolls with its roll attached.
  expect(phase(sheet)).toBe('travel')
  expect(getComputedStyle(sheet).animation).toContain(`${TRAVEL_DURATION}ms`)
  expect(getComputedStyle(roll).animation).toBe('')
  for (const element of ink(sheet)) expect(element).toHaveStyle({ opacity: '0' })
  // Another element's or another animation's end, such as that of the paper moving against the sheet, does not end
  // the travel.
  ended(roll, sheetUp)
  ended(sheet, paintUp)
  ended(sheet, inkIn)
  expect(phase(sheet)).toBe('travel')
  ended(sheet, sheetUp)
  // Reveal: the content fades in on the settled sheet, then rests.
  expect(phase(sheet)).toBe('reveal')
  for (const element of ink(sheet)) expect(getComputedStyle(element).animation).toContain(`${INK_FADE}ms`)
  ended(ink(sheet)[0], inkIn)
  expect(phase(sheet)).toBe('open')
  for (const element of [sheet, ...ink(sheet)]) expect(getComputedStyle(element).animation).toBe('')
  // At rest the roll lies on the top edge again.
  expect(roll).toHaveStyle({ top: '-7px' })
})

test('a slow sheet keeps travelling until its own animation ends; without animations timers move on (#509)', () => {
  vi.useFakeTimers()
  const running = [{ playState: 'running' }] as unknown as Animation[]
  Element.prototype.getAnimations = () => running
  try {
    render(<Sample />)
    const sheet = screen.getByRole('dialog')
    startTravel(sheet)
    act(() => { vi.advanceTimersByTime(TRAVEL_DURATION * 2) })
    expect(phase(sheet)).toBe('travel')
    ended(sheet, sheetUp)
    expect(phase(sheet)).toBe('reveal')
  } finally { delete (Element.prototype as Partial<Element>).getAnimations }
  cleanup()
  render(<Sample />)
  const sheet = screen.getByRole('dialog')
  for (const [duration, next] of [[CLOSED_HOLD, 'travel'], [TRAVEL_DURATION, 'reveal'], [INK_FADE, 'open']] as const) {
    act(() => { vi.advanceTimersByTime(duration + 100) })
    expect(phase(sheet)).toBe(next)
  }
})

function Pending({ pending, text }: { pending: boolean; text: string }) {
  return <AppThemeProvider>
    <ParchmentDialog open pending={pending} aria-labelledby="pending-title">
      <DialogTitle id="pending-title">Deck auswählen</DialogTitle>
      <DialogContent>{text}</DialogContent>
    </ParchmentDialog>
  </AppThemeProvider>
}

test('a sheet waits invisibly for content being prepared and takes its bounds only from the closed roll on', () => {
  vi.useFakeTimers()
  let size = { width: 320, height: 120 }
  const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ ...size, x: 0, y: 0, top: 0, left: 0, right: size.width, bottom: size.height, toJSON() {} }))
  try {
    const { rerender } = render(<Pending pending text="Decks werden geladen…" />)
    const sheet = screen.getByRole('dialog', { name: 'Deck auswählen' })
    // Waiting: named and focused, but nothing of the sheet shows and its bounds follow the content.
    expect(phase(sheet)).toBe('waiting')
    expect(sheet).toHaveStyle({ opacity: '0' })
    expect(getComputedStyle(sheet).animation).toContain(`${PREPARE_LIMIT}ms`)
    expect(sheet.contains(document.activeElement)).toBe(true)
    expect(sheet.style.height).toBe('')
    // The content is ready: the closed roll appears with the bounds of the prepared content.
    size = { width: 320, height: 420 }
    rerender(<Pending pending={false} text="Liste" />)
    expect(phase(sheet)).toBe('closed')
    expect(sheet).toHaveStyle({ height: '420px' })
    settle(sheet)
    // Content that is still loading after the limit does not hold the sheet back.
    cleanup()
    render(<Pending pending text="Decks werden geladen…" />)
    const slow = screen.getByRole('dialog')
    ended(slow, waitPrepared)
    expect(phase(slow)).toBe('closed')
    cleanup()
    render(<Pending pending text="Decks werden geladen…" />)
    act(() => { vi.advanceTimersByTime(PREPARE_LIMIT + 100) })
    expect(phase(screen.getByRole('dialog'))).toBe('closed')
  } finally { measure.mockRestore() }
})

test('the sheet keeps its bounds until it has settled, whatever content arrives meanwhile (#509)', () => {
  vi.useFakeTimers()
  let size = { width: 320, height: 180 }
  const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ ...size, x: 0, y: 0, top: 0, left: 0, right: size.width, bottom: size.height, toJSON() {} }))
  try {
    render(<Sample />)
    const sheet = screen.getByRole('dialog')
    expect(sheet).toHaveStyle({ width: '320px', height: '180px', maxWidth: '320px', maxHeight: '180px', boxSizing: 'border-box' })
    size = { width: 320, height: 420 }
    startTravel(sheet)
    expect(sheet).toHaveStyle({ height: '180px' })
    ended(sheet, sheetUp)
    // Settled: the sheet takes its content's size again before the content fades in.
    expect(phase(sheet)).toBe('reveal')
    for (const property of ['height', 'width', 'maxHeight', 'maxWidth', 'boxSizing'] as const) expect(sheet.style[property]).toBe('')
  } finally { measure.mockRestore() }
})

test('until its content shows, Enter and Space cannot activate an invisible control; Escape still closes (#509)', () => {
  vi.useFakeTimers()
  const onClose = vi.fn()
  render(<Sample onClose={onClose} />)
  const sheet = screen.getByRole('dialog')
  const button = within(sheet).getByRole('button', { name: 'Link kopieren' })
  expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(false)
  expect(fireEvent.keyDown(button, { key: ' ' })).toBe(false)
  settle(sheet)
  expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true)
  cleanup()
  render(<Sample onClose={onClose} />)
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  expect(onClose).toHaveBeenCalledOnce()
})

test('nothing is activated before it shows: not during the opening or the content fade, nor a seal before its stamp (#509)', () => {
  vi.useFakeTimers()
  const onConfirm = vi.fn()
  render(<Sealed open onConfirm={onConfirm} />)
  const sheet = screen.getByRole('dialog')
  const seal = within(sheet).getByRole('button', { name: 'Endgültig löschen' })
  // A click dispatched straight to the control skips the hit test that the transparent content already fails.
  seal.click()
  startTravel(sheet)
  seal.click()
  ended(sheet, sheetUp)
  expect(phase(sheet)).toBe('reveal')
  seal.click()
  expect(fireEvent.keyDown(seal, { key: 'Enter' })).toBe(false)
  expect(fireEvent.keyUp(seal, { key: ' ' })).toBe(false)
  expect(onConfirm).not.toHaveBeenCalled()
  // Escape still closes while the content fades in.
  expect(fireEvent.keyDown(sheet, { key: 'Escape' })).toBe(true)
  ended(ink(sheet)[0], inkIn)
  expect(phase(sheet)).toBe('open')
  // The content rests, but the seal is still transparent until its stamp brings it onto the paper.
  const wax = seal.querySelector<SVGElement>('.wax-seal')!
  wax.style.opacity = '0'
  seal.click()
  expect(fireEvent.keyDown(seal, { key: 'Enter' })).toBe(false)
  expect(onConfirm).not.toHaveBeenCalled()
  expect(fireEvent.keyDown(within(sheet).getByRole('button', { name: 'Abbrechen' }), { key: 'Enter' })).toBe(true)
  wax.style.removeProperty('opacity')
  expect(fireEvent.keyDown(seal, { key: 'Enter' })).toBe(true)
  seal.click()
  expect(onConfirm).toHaveBeenCalledOnce()
})

test('closing while the content fades in leaves from where ink and seals are, never fully visible first (#509)', () => {
  vi.useFakeTimers()
  const { rerender } = render(<Sealed open />)
  const sheet = screen.getByRole('dialog')
  startTravel(sheet)
  ended(sheet, sheetUp)
  expect(phase(sheet)).toBe('reveal')
  const title = ink(sheet)[0] as HTMLElement
  const wax = sheet.querySelector<SVGElement>('.wax-seal')!
  // As a browser shows them a moment into the fade: faint ink and a seal that waits for its stamp.
  title.style.opacity = '0.2'
  wax.style.opacity = '0'
  rerender(<Sealed open={false} />)
  expect(sheet).toHaveAttribute('data-rolling-up')
  expect(title.style.getPropertyValue('--fade-from')).toBe('0.2')
  expect(wax.style.getPropertyValue('--fade-from')).toBe('0')
  expect(getComputedStyle(title).animation).toContain(inkOut.name)
  expect(getComputedStyle(wax).animation).toContain(sealOff.name)
  // The fades start from the captured state, not from the fully visible underlying style.
  for (const fade of [inkOut, sealOff]) expect(fade.styles).toMatch(/from\{opacity:var\(--fade-from, 1\)/)
})

function Stacked({ open, closesUnder }: { open: boolean; closesUnder: 'blank' | 'revealed' }) {
  return <AppThemeProvider>
    <ParchmentDialog open={open} covered closesUnder={closesUnder} aria-labelledby="lower-title"><DialogTitle id="lower-title">Gruppenmitglied</DialogTitle></ParchmentDialog>
    <ParchmentDialog open={open} aria-labelledby="upper-title"><DialogTitle id="upper-title">Deck</DialogTitle></ParchmentDialog>
  </AppThemeProvider>
}

test.each(['blank', 'revealed'] as const)('a covered sheet closing beneath a %s sheet rests still and disappears as that sheet rolls up (#548)', state => {
  vi.useFakeTimers()
  const { rerender } = render(<Stacked open closesUnder={state} />)
  const [lower, upper] = screen.getAllByRole('dialog', { hidden: true })
  settle(lower)
  if (state === 'revealed') settle(upper)
  else startTravel(upper)
  rerender(<Stacked open={false} closesUnder={state} />)
  // Only the upper sheet rolls up, after its content fade if it was revealed.
  expect(upper).toHaveAttribute('data-rolling-up')
  expect(getComputedStyle(upper).getPropertyValue('--roll-delay')).toBe(state === 'revealed' ? `${INK_FADE}ms` : '')
  // The lower sheet keeps its content and stays where it rests, then disappears at once as the upper one starts to roll.
  expect(lower).not.toHaveAttribute('data-rolling-up')
  expect(lower).toHaveAttribute('data-vanishing', state)
  expect(getComputedStyle(lower).animation).toContain(vanish.name)
  expect(getComputedStyle(lower).getPropertyValue('--vanish-delay')).toBe(state === 'revealed' ? `${INK_FADE}ms` : '')
  for (const element of ink(lower)) expect(getComputedStyle(element).animation).not.toContain(inkOut.name)
  expect(lower.style.getPropertyValue('--roll-offset')).toBe('')
  // Both leave together, once the upper sheet has rolled up.
  const leaves = state === 'revealed' ? CLOSE_DURATION : ROLL_UP_DURATION
  act(() => { vi.advanceTimersByTime(leaves - 1) })
  expect([lower, upper].every(sheet => sheet.isConnected)).toBe(true)
  act(() => { vi.advanceTimersByTime(2) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
})

test('the owner learns while the dialog is open whether its content shows (#548)', () => {
  const revealed = vi.fn()
  const { rerender } = render(<AppThemeProvider><ParchmentDialog open onRevealedChange={revealed} aria-label="Deck"><DialogTitle>Deck</DialogTitle></ParchmentDialog></AppThemeProvider>)
  const sheet = screen.getByRole('dialog')
  expect(revealed.mock.calls).toEqual([[false]])
  settle(sheet)
  expect(revealed.mock.calls).toEqual([[false], [true]])
  rerender(<AppThemeProvider><ParchmentDialog open={false} onRevealedChange={revealed} aria-label="Deck"><DialogTitle>Deck</DialogTitle></ParchmentDialog></AppThemeProvider>)
  expect(revealed).toHaveBeenCalledTimes(2)
})

test('the roll-up takes 450ms and decelerates to the bottom edge (#548)', () => {
  const { rerender } = render(<Sample />)
  const sheet = screen.getByRole('dialog')
  settle(sheet)
  rerender(<Sample open={false} />)
  expect(ROLL_UP_DURATION).toBe(450)
  expect(CLOSE_DURATION).toBe(INK_FADE + 450)
  for (const animated of [getComputedStyle(sheet).animation, getComputedStyle(sheet, '::after').animation]) {
    expect(animated).toContain(`${ROLL_UP_DURATION}ms ${ROLL_UP_EASING}`)
  }
  // Starts briskly (no ease-in) and ends at rest: the curve's last control point lies on the end point's level.
  const [x1, y1, , y2] = ROLL_UP_EASING.match(/[\d.]+/g)!.map(Number)
  expect(y1 / x1).toBeGreaterThanOrEqual(1)
  expect(y2).toBe(1)
})

test('closing a sheet at rest reads no computed style of its content (#548)', () => {
  const { rerender } = render(<Sample />)
  const sheet = screen.getByRole('dialog')
  settle(sheet)
  const read = vi.spyOn(window, 'getComputedStyle')
  rerender(<Sample open={false} />)
  expect(sheet).toHaveAttribute('data-rolling-up')
  expect(read.mock.calls.filter(([element]) => ink(sheet).includes(element))).toEqual([])
  for (const element of ink(sheet)) expect((element as HTMLElement).style.getPropertyValue('--fade-from')).toBe('')
})

test('on close the content fades before the blank sheet rolls down, then the dialog reports that it has left (#456, #509)', () => {
  vi.useFakeTimers()
  const onExited = vi.fn()
  const { rerender } = render(<Sample onExited={onExited} />)
  const sheet = screen.getByRole('dialog')
  const roll = sheet.querySelector('[data-parchment-roll]')!
  settle(sheet)
  rerender(<Sample open={false} onExited={onExited} />)
  expect(sheet).toHaveAttribute('data-rolling-up')
  expect(getComputedStyle(sheet).animation).toContain(`${sheetDown.name} ${ROLL_UP_DURATION}ms`)
  expect(roll).toHaveStyle({ top: 'calc(100% - 11px)' })
  for (const element of ink(sheet)) expect(getComputedStyle(element).animation).toContain(`${INK_FADE}ms`)
  expect(getComputedStyle(sheet).getPropertyValue('--roll-delay')).toBe(`${INK_FADE}ms`)
  act(() => { vi.advanceTimersByTime(CLOSE_DURATION - 50) })
  expect(screen.getByRole('dialog', { hidden: true })).toBeInTheDocument()
  expect(onExited).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(100) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  expect(onExited).toHaveBeenCalledOnce()
})

test('closing during the opening rolls the blank sheet down at once, without showing its content (#509)', () => {
  vi.useFakeTimers()
  const onExited = vi.fn()
  const { rerender } = render(<Sample onExited={onExited} />)
  const sheet = screen.getByRole('dialog')
  startTravel(sheet)
  rerender(<Sample open={false} onExited={onExited} />)
  expect(sheet).toHaveAttribute('data-rolling-up')
  expect(getComputedStyle(sheet).getPropertyValue('--roll-delay')).toBe('')
  for (const element of ink(sheet)) expect(element).toHaveStyle({ opacity: '0' })
  // The interrupted travel never reveals the content.
  ended(sheet, sheetUp)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION - 20) })
  expect(phase(sheet)).toBe('travel')
  expect(onExited).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(40) })
  expect(onExited).toHaveBeenCalledOnce()
})

test('reversing a close travels up from where the sheet is, cancels the exit and clears the previous direction (#507, #509)', () => {
  vi.useFakeTimers()
  const onExited = vi.fn()
  const { rerender } = render(<Sample onExited={onExited} />)
  const paper = screen.getByRole('dialog')
  settle(paper)
  rerender(<Sample open={false} onExited={onExited} />)
  expect(paper).toHaveAttribute('data-rolling-up')
  act(() => { vi.advanceTimersByTime(200) })
  rerender(<Sample open onExited={onExited} />)
  // No second closed roll: the visible sheet turns back and travels up at once.
  expect(phase(paper)).toBe('travel')
  expect(paper).not.toHaveAttribute('data-rolling-up')
  act(() => { vi.advanceTimersByTime(CLOSE_DURATION) })
  expect(screen.getByRole('dialog')).toBe(paper)
  expect(paper).not.toHaveAttribute('inert')
  expect(onExited).not.toHaveBeenCalled()
  ended(paper, sheetUp)
  ended(ink(paper)[0], inkIn)
  expect(phase(paper)).toBe('open')
  rerender(<Sample open={false} onExited={onExited} />)
  act(() => { vi.advanceTimersByTime(CLOSE_DURATION + 50) })
  expect(onExited).toHaveBeenCalledOnce()
  expect(paper).not.toBeInTheDocument()
  // Once it has left, the next opening starts from the closed roll again.
  rerender(<Sample open onExited={onExited} />)
  expect(phase(screen.getByRole('dialog'))).toBe('closed')
})

test('under reduced motion the dialog opens at rest with its content and leaves at once (#456, #509)', () => {
  reduceMotion()
  vi.useFakeTimers()
  const { rerender } = render(<Sample />)
  const sheet = screen.getByRole('dialog')
  expect(phase(sheet)).toBe('open')
  expect(sheet.style.height).toBe('')
  for (const element of [sheet, ...ink(sheet)]) expect(getComputedStyle(element).animation).toBe('')
  rerender(<Sample open={false} />)
  act(() => { vi.advanceTimersByTime(1) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
})

test('the owner learns when the dialog has opened, for its initial focus (#462)', () => {
  vi.useFakeTimers()
  const onEntered = vi.fn()
  const { rerender } = render(<Sample open={false} onEntered={onEntered} />)
  expect(onEntered).not.toHaveBeenCalled()
  rerender(<Sample onEntered={onEntered} />)
  act(() => { vi.advanceTimersByTime(1) })
  expect(onEntered).toHaveBeenCalledOnce()
})

test('while its sheet rolls up the page is exposed again and the inert sheet ignores further close requests (#462)', () => {
  vi.useFakeTimers()
  const onClose = vi.fn()
  const { rerender } = render(<Sample onClose={onClose} />)
  expect(screen.queryByRole('button', { name: 'Page action' })).not.toBeInTheDocument()
  rerender(<Sample open={false} onClose={onClose} />)
  expect(screen.getByRole('button', { name: 'Page action' })).toBeInTheDocument()
  const dialog = screen.getByRole('dialog', { hidden: true })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(dialog).toHaveAttribute('inert')
  fireEvent.keyDown(dialog, { key: 'Escape' })
  const backdrop = document.querySelector('.MuiDialog-container')!
  fireEvent.mouseDown(backdrop)
  fireEvent.click(backdrop)
  expect(onClose).not.toHaveBeenCalled()
})

function Sealed({ open, busy = false, onConfirm = () => {} }: { open: boolean; busy?: boolean; onConfirm?: () => void }) {
  return <AppThemeProvider>
    <ParchmentDialog open={open} aria-labelledby="sealed-title">
      <DialogTitle id="sealed-title">Spiel endgültig löschen?</DialogTitle>
      <DialogSealActions seal={<DialogSeal symbol="trash" label={busy ? 'Bitte warten…' : 'Endgültig löschen'} busy={busy} onClick={onConfirm} />}>
        <Button autoFocus>Abbrechen</Button>
      </DialogSealActions>
    </ParchmentDialog>
  </AppThemeProvider>
}

test('the main action is a captioned seal above the ink buttons, stamped afresh on every opening (#462)', () => {
  vi.useFakeTimers()
  const onConfirm = vi.fn()
  const { rerender } = render(<Sealed open onConfirm={onConfirm} />)
  const dialog = screen.getByRole('dialog', { name: 'Spiel endgültig löschen?' })
  expect(within(dialog).getAllByRole('button').map(button => button.textContent)).toEqual(['Endgültig löschen', 'Abbrechen'])
  const seal = within(dialog).getByRole('button', { name: 'Endgültig löschen' })
  expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus()
  settle(dialog)
  fireEvent.click(seal)
  expect(onConfirm).toHaveBeenCalledOnce()
  rerender(<Sealed open={false} onConfirm={onConfirm} />)
  act(() => { vi.advanceTimersByTime(CLOSE_DURATION + 50) })
  rerender(<Sealed open onConfirm={onConfirm} />)
  expect(screen.getByRole('button', { name: 'Endgültig löschen' })).not.toBe(seal)
  // Reopened before it had rolled up: the content, and with it the stamp, starts afresh too.
  const reopened = screen.getByRole('button', { name: 'Endgültig löschen' })
  rerender(<Sealed open={false} onConfirm={onConfirm} />)
  rerender(<Sealed open onConfirm={onConfirm} />)
  expect(screen.getByRole('button', { name: 'Endgültig löschen' })).not.toBe(reopened)
})

test('a busy seal shows its busy caption and cannot be activated (#462)', () => {
  const onConfirm = vi.fn()
  render(<Sealed open busy onConfirm={onConfirm} />)
  const seal = screen.getByRole('button', { name: 'Bitte warten…' })
  expect(seal).toHaveTextContent('Bitte warten…')
  expect(seal).toHaveAttribute('aria-busy', 'true')
  fireEvent.click(seal)
  expect(onConfirm).not.toHaveBeenCalled()
})

function Stamped({ open, later = false }: { open: boolean; later?: boolean }) {
  return <AppThemeProvider>
    <ParchmentDialog open={open} aria-label="Sample">
      <DialogContent>
        <DialogSeal symbol="check" label="Verstanden" caption="Verstanden" />
        {later && <DialogSeal symbol="copy" label="Link kopieren" caption="Link kopieren" />}
      </DialogContent>
    </ParchmentDialog>
  </AppThemeProvider>
}
const stampDelay = (name: string) => {
  const seal = screen.getByRole('button', { name, hidden: true }).querySelector<SVGElement>('.wax-seal')!
  return Number(/(\d+)ms backwards/.exec(getComputedStyle(seal).animation)?.[1])
}

test('a dialog seal is stamped once the content shows, on every opening; a later seal at once (#457, #509)', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  const { rerender } = render(<Stamped open />)
  const sheet = screen.getByRole('dialog')
  startTravel(sheet)
  // Unstamped and hidden while the blank sheet travels; stamped after the content has faded in.
  expect(Number.isNaN(stampDelay('Verstanden'))).toBe(true)
  ended(sheet, sheetUp)
  expect(phase(sheet)).toBe('reveal')
  expect(stampDelay('Verstanden')).toBe(INK_FADE)
  act(() => { vi.advanceTimersByTime(INK_FADE + 300) })
  rerender(<Stamped open later />)
  expect(stampDelay('Link kopieren')).toBe(0)
  expect(stampDelay('Verstanden')).toBe(INK_FADE)
  rerender(<Stamped open={false} later />)
  act(() => { vi.advanceTimersByTime(CLOSE_DURATION + 50) })
  rerender(<Stamped open />)
  expect(Number.isNaN(stampDelay('Verstanden'))).toBe(true)
  settle(screen.getByRole('dialog'))
  expect(stampDelay('Verstanden')).toBe(INK_FADE)
})

test('useRetained keeps the last subject while it is cleared (#457)', () => {
  function Probe({ value }: { value: string | null }) {
    return <span>{useRetained(value)}</span>
  }
  const { rerender } = render(<Probe value="Frodo" />)
  rerender(<Probe value={null} />)
  expect(screen.getByText('Frodo')).toBeInTheDocument()
  rerender(<Probe value="Sam" />)
  expect(screen.getByText('Sam')).toBeInTheDocument()
})
