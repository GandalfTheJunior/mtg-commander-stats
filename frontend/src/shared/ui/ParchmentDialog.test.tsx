import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Button from '@mui/material/Button'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import { DialogSeal, DialogSealActions, ROLL_UP_DURATION, ParchmentDialog, UNROLL_DURATION } from './ParchmentDialog'
import { useRetained } from './useRetained'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { parchmentTheme } from '../../theme/theme'

const original = window.matchMedia
afterEach(() => { window.matchMedia = original; vi.useRealTimers() })

function reduceMotion() {
  window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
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

test('the dialog stays while its sheet rolls up and then reports that it has left (#456)', () => {
  vi.useFakeTimers()
  const onExited = vi.fn()
  const { rerender } = render(<Sample onExited={onExited} />)
  const sheet = screen.getByRole('dialog')
  const roll = sheet.querySelector('[data-parchment-roll]')!
  expect(roll).toHaveAttribute('aria-hidden', 'true')
  expect(roll).toHaveStyle({ top: '-7px', height: '18px' })
  for (const element of [sheet, roll]) expect(getComputedStyle(element).animation).toContain(`${UNROLL_DURATION}ms`)
  rerender(<Sample open={false} onExited={onExited} />)
  for (const element of [sheet, roll]) expect(getComputedStyle(element).animation).toContain(`${ROLL_UP_DURATION}ms`)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION - 50) })
  expect(screen.getByRole('dialog', { hidden: true })).toBeInTheDocument()
  expect(onExited).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(100) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  expect(onExited).toHaveBeenCalledOnce()
})

test('reversing a close cancels the pending exit and clears the previous direction (#507)', () => {
  vi.useFakeTimers()
  const onExited = vi.fn()
  const { rerender } = render(<Sample onExited={onExited} />)
  const paper = screen.getByRole('dialog')
  rerender(<Sample open={false} onExited={onExited} />)
  expect(paper).toHaveAttribute('data-rolling-up')
  act(() => { vi.advanceTimersByTime(100) })
  rerender(<Sample open onExited={onExited} />)
  act(() => { vi.advanceTimersByTime(UNROLL_DURATION) })
  expect(screen.getByRole('dialog')).toBe(paper)
  expect(paper).not.toHaveAttribute('data-rolling-up')
  expect(paper).not.toHaveAttribute('inert')
  expect(onExited).not.toHaveBeenCalled()
  rerender(<Sample open={false} onExited={onExited} />)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION + 50) })
  expect(onExited).toHaveBeenCalledOnce()
  expect(paper).not.toBeInTheDocument()
})

test('under reduced motion the dialog leaves at once (#456)', () => {
  reduceMotion()
  vi.useFakeTimers()
  const { rerender } = render(<Sample />)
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
  fireEvent.click(seal)
  expect(onConfirm).toHaveBeenCalledOnce()
  rerender(<Sealed open={false} onConfirm={onConfirm} />)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION + 50) })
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

test('a dialog seal is stamped after the sheet has unrolled, on every opening; a later seal at once (#457)', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  const { rerender } = render(<Stamped open />)
  expect(stampDelay('Verstanden')).toBe(UNROLL_DURATION)
  act(() => { vi.advanceTimersByTime(UNROLL_DURATION + 100) })
  rerender(<Stamped open later />)
  expect(stampDelay('Link kopieren')).toBe(0)
  rerender(<Stamped open={false} later />)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION + 50) })
  rerender(<Stamped open />)
  expect(stampDelay('Verstanden')).toBe(UNROLL_DURATION)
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
