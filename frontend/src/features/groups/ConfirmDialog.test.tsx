import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Typography } from '@mui/material'
import { ConfirmDialog } from './MembersDirectory'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { ROLL_UP_DURATION } from '../../shared/ui/ParchmentDialog'
import type { WaxSealSymbol } from '../../shared/ui/WaxSealButton'

afterEach(() => { vi.useRealTimers() })

function Sample({ open = true, busy = false, symbol = 'trash' as WaxSealSymbol, onConfirm = () => {}, onClose = () => {} }) {
  return <AppThemeProvider>
    <ConfirmDialog open={open} id="sample" title="Mitglied entfernen?" confirm="Mitglied entfernen" symbol={symbol} busy={busy}
      note="Ein späterer Beitritt ist möglich." onConfirm={onConfirm} onClose={onClose}>
      <Typography>Möchtest du Frodo wirklich entfernen?</Typography>
    </ConfirmDialog>
  </AppThemeProvider>
}

test('the main action is a captioned wax seal named as before, with Abbrechen below it as an ink button (#457)', () => {
  const onConfirm = vi.fn()
  render(<Sample onConfirm={onConfirm} />)
  const dialog = screen.getByRole('dialog', { name: 'Mitglied entfernen?' })
  expect(dialog.closest('[data-parchment-dialog]')).not.toBeNull()
  const seal = within(dialog).getByRole('button', { name: 'Mitglied entfernen' })
  expect(seal.querySelector('.wax-seal')).not.toBeNull()
  expect(seal).toHaveTextContent('Mitglied entfernen')
  const cancel = within(dialog).getByRole('button', { name: 'Abbrechen' })
  expect(cancel).toHaveClass('MuiButton-outlined')
  expect(cancel.querySelector('.wax-seal')).toBeNull()
  expect(seal.compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  fireEvent.click(seal)
  expect(onConfirm).toHaveBeenCalledOnce()
})

test('a destructive dialog does not move the initial focus onto its seal, so Enter cannot confirm it (#457)', () => {
  render(<Sample />)
  const dialog = screen.getByRole('dialog', { name: 'Mitglied entfernen?' })
  expect(dialog.contains(document.activeElement)).toBe(true)
  expect(within(dialog).getByRole('button', { name: 'Mitglied entfernen' })).not.toHaveFocus()
})

test('while busy the seal shows its busy state and cannot be activated again (#457)', () => {
  const onConfirm = vi.fn()
  const onClose = vi.fn()
  render(<Sample busy onConfirm={onConfirm} onClose={onClose} />)
  const dialog = screen.getByRole('dialog', { name: 'Mitglied entfernen?' })
  const seal = within(dialog).getByRole('button', { name: 'Mitglied entfernen' })
  expect(seal).toBeDisabled()
  expect(seal).toHaveAttribute('aria-busy', 'true')
  fireEvent.click(seal)
  expect(onConfirm).not.toHaveBeenCalled()
  expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toBeDisabled()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  expect(onClose).not.toHaveBeenCalled()
})

test('the dialog stays while its sheet rolls up after closing (#457)', () => {
  vi.useFakeTimers()
  const { rerender } = render(<Sample />)
  rerender(<Sample open={false} />)
  act(() => { vi.advanceTimersByTime(ROLL_UP_DURATION - 50) })
  expect(screen.getByRole('dialog', { hidden: true })).toHaveTextContent('Möchtest du Frodo wirklich entfernen?')
  act(() => { vi.advanceTimersByTime(100) })
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
})
