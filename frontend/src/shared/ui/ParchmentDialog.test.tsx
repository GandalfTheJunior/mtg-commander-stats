import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Button from '@mui/material/Button'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import { CLOSE_FADE_DURATION, ParchmentDialog } from './ParchmentDialog'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { parchmentTheme } from '../../theme/theme'

const original = window.matchMedia
afterEach(() => { window.matchMedia = original; vi.useRealTimers() })

function reduceMotion() {
  window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
}

function Sample({ open = true, onClose = () => {} }: { open?: boolean; onClose?: () => void }) {
  return <AppThemeProvider>
    <ParchmentDialog open={open} onClose={onClose} aria-labelledby="sample-title" aria-describedby="sample-body">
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

test('closing fades the dialog out (#456)', () => {
  vi.useFakeTimers()
  const { rerender } = render(<Sample />)
  rerender(<Sample open={false} />)
  act(() => { vi.advanceTimersByTime(CLOSE_FADE_DURATION - 50) })
  expect(screen.getByRole('dialog', { hidden: true })).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(100) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
})

test('under reduced motion the dialog leaves at once (#456)', () => {
  reduceMotion()
  vi.useFakeTimers()
  const { rerender } = render(<Sample />)
  rerender(<Sample open={false} />)
  act(() => { vi.advanceTimersByTime(1) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
})
