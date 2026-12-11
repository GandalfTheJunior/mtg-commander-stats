import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Button from '@mui/material/Button'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import { DialogSeal, ROLL_UP_DURATION, ParchmentDialog, UNROLL_DURATION } from './ParchmentDialog'
import { useRetained } from './useRetained'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { parchmentTheme } from '../../theme/theme'

const original = window.matchMedia
afterEach(() => { window.matchMedia = original; vi.useRealTimers() })

function reduceMotion() {
  window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
}

function Sample({ open = true, onClose = () => {}, onExited }: { open?: boolean; onClose?: () => void; onExited?: () => void }) {
  return <AppThemeProvider>
    <ParchmentDialog open={open} onClose={onClose} onExited={onExited} aria-labelledby="sample-title" aria-describedby="sample-body">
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
  rerender(<Sample open={false} onExited={onExited} />)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION - 50) })
  expect(screen.getByRole('dialog', { hidden: true })).toBeInTheDocument()
  expect(onExited).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(100) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  expect(onExited).toHaveBeenCalledOnce()
})

test('under reduced motion the dialog leaves at once (#456)', () => {
  reduceMotion()
  vi.useFakeTimers()
  const { rerender } = render(<Sample />)
  rerender(<Sample open={false} />)
  act(() => { vi.advanceTimersByTime(1) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
})

function Sealed({ open, later = false }: { open: boolean; later?: boolean }) {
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
  const { rerender } = render(<Sealed open />)
  expect(stampDelay('Verstanden')).toBe(UNROLL_DURATION)
  act(() => { vi.advanceTimersByTime(UNROLL_DURATION + 100) })
  rerender(<Sealed open later />)
  expect(stampDelay('Link kopieren')).toBe(0)
  rerender(<Sealed open={false} later />)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION + 50) })
  rerender(<Sealed open />)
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
