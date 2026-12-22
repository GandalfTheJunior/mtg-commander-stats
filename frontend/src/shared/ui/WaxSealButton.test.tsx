import type { ReactElement } from 'react'
import { fireEvent, render as renderPlain, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { WaxSealButton, WaxSealLink, type WaxSealSymbol } from './WaxSealButton'
import { AppThemeProvider } from '../../theme/AppThemeProvider'

// The seal reads its colors from `palette.wax`, as inside the app.
const render = (ui: ReactElement) => renderPlain(ui, { wrapper: AppThemeProvider })

test('renders one native button named by its label, with the seal hidden from assistive technology (#387)', () => {
  const onClick = vi.fn()
  const { container } = render(<WaxSealButton symbol="addPlayer" label="Spieler hinzufügen" onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Spieler hinzufügen' })
  expect(button).toHaveAttribute('type', 'button')
  expect(button).toHaveTextContent('')
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(container.querySelector('svg')).toHaveAttribute('focusable', 'false')
  fireEvent.click(button)
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('a disabled seal does not activate', () => {
  const onClick = vi.fn()
  render(<WaxSealButton symbol="save" label="Spiel speichern" disabled onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Spiel speichern' })
  expect(button).toBeDisabled()
  fireEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()
})

test('type="submit" submits the surrounding form', () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
  render(<form onSubmit={onSubmit}><WaxSealButton symbol="save" label="Spiel speichern" type="submit" /></form>)
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('busy blocks activation and submission and marks the button busy under its new name', () => {
  const onClick = vi.fn()
  const onSubmit = vi.fn()
  render(<form onSubmit={onSubmit}><WaxSealButton symbol="save" label="Spiel wird gespeichert…" type="submit" busy onClick={onClick} /></form>)
  const button = screen.getByRole('button', { name: 'Spiel wird gespeichert…' })
  expect(button).toBeDisabled()
  expect(button).toHaveAttribute('aria-busy', 'true')
  fireEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('every symbol draws its own relief (#457, #490)', () => {
  const all = ['addPlayer', 'save', 'play', 'copy', 'share', 'plus', 'check', 'leave', 'trash', 'recheck', 'key'] as const
  const { container, rerender } = render(<WaxSealButton symbol="addPlayer" label="Seal" />)
  const reliefs = all.map(symbol => {
    rerender(<WaxSealButton symbol={symbol} label="Seal" />)
    return container.querySelector('.wax-symbol')?.innerHTML
  })
  expect(new Set(reliefs).size).toBe(all.length)
})

test('each symbol draws its own relief', () => {
  const { container, rerender } = render(<WaxSealButton symbol="addPlayer" label="Spieler hinzufügen" />)
  const addPlayer = container.querySelector('.wax-symbol')?.innerHTML
  rerender(<WaxSealButton symbol="save" label="Spiel speichern" />)
  expect(container.querySelector('.wax-symbol')?.innerHTML).not.toBe(addPlayer)
})

test('a captioned seal keeps its accessible name and shows the caption (#456)', () => {
  render(<WaxSealButton symbol="copy" label="Link kopieren" caption="Link kopieren" stampDelay={450} />)
  const button = screen.getByRole('button', { name: 'Link kopieren' })
  expect(button).toHaveTextContent('Link kopieren')
})

test('the copy and share seals draw distinct reliefs (#456)', () => {
  const { container, rerender } = render(<WaxSealButton symbol="copy" label="Link kopieren" />)
  const copy = container.querySelector('.wax-symbol')?.innerHTML
  rerender(<WaxSealButton symbol="share" label="Link teilen" />)
  expect(container.querySelector('.wax-symbol')?.innerHTML).not.toBe(copy)
})

test('every symbol, including the entry-action reliefs (#471), draws a distinct relief', () => {
  const all: WaxSealSymbol[] = ['addPlayer', 'save', 'play', 'copy', 'share', 'create', 'recordGame', 'repeatGame', 'quickProfile']
  const { container, rerender } = render(<WaxSealButton symbol="addPlayer" label="Seal" />)
  const reliefs = all.map(symbol => {
    rerender(<WaxSealButton symbol={symbol} label="Seal" />)
    return container.querySelector('.wax-symbol')?.innerHTML
  })
  expect(new Set(reliefs).size).toBe(all.length)
})

test('focusableWhileBusy keeps a busy seal focusable but drops its activations (#471)', () => {
  const onClick = vi.fn()
  const { rerender } = render(<WaxSealButton symbol="addPlayer" label="Spieler einladen" busy focusableWhileBusy onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Spieler einladen' })
  expect(button).toBeEnabled()
  expect(button).toHaveAttribute('aria-disabled', 'true')
  expect(button).toHaveAttribute('aria-busy', 'true')
  button.focus()
  expect(button).toHaveFocus()
  fireEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()
  rerender(<WaxSealButton symbol="addPlayer" label="Spieler einladen" focusableWhileBusy onClick={onClick} />)
  expect(button).not.toHaveAttribute('aria-disabled')
  expect(button).not.toHaveAttribute('aria-busy')
  fireEvent.click(button)
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('a seal link is a real link named by its label with a visual caption only (#471)', () => {
  render(<MemoryRouter initialEntries={['/start']}><Routes>
    <Route path="/start" element={<WaxSealLink to="/target" symbol="recordGame" label="Spiel erfassen: Friday Commander" caption="Spiel erfassen" />} />
    <Route path="/target" element={<p>Target route</p>} />
  </Routes></MemoryRouter>)
  const link = screen.getByRole('link', { name: 'Spiel erfassen: Friday Commander' })
  expect(link).toHaveAttribute('href', '/target')
  expect(link.querySelector('.wax-caption')).toHaveAttribute('aria-hidden', 'true')
  expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  // Modifier clicks are left to the browser (new tab/window) instead of navigating in place.
  fireEvent.click(link, { ctrlKey: true })
  fireEvent.click(link, { metaKey: true })
  expect(screen.queryByText('Target route')).not.toBeInTheDocument()
  fireEvent.click(link)
  expect(screen.getByText('Target route')).toBeInTheDocument()
})

test('the trash, pencil and archive seals draw distinct reliefs (#462)', () => {
  const { container, rerender } = render(<WaxSealButton symbol="trash" label="Endgültig löschen" />)
  const reliefs = [container.querySelector('.wax-symbol')?.innerHTML]
  for (const symbol of ['pencil', 'archive', 'copy'] as const) {
    rerender(<WaxSealButton symbol={symbol} label="Seal" />)
    reliefs.push(container.querySelector('.wax-symbol')?.innerHTML)
  }
  expect(new Set(reliefs).size).toBe(4)
})

test('the key relief uses the shared relief stroke and shadow (#490)', () => {
  const { container } = render(<WaxSealButton symbol="key" label="Anmelden" caption="Anmelden" />)
  const relief = container.querySelector('.wax-symbol')
  expect(relief).toHaveAttribute('stroke-width', '4')
  expect(relief?.querySelector('circle')).not.toBeNull()
  expect(relief?.querySelector('path')).not.toBeNull()
  expect(screen.getByRole('button', { name: 'Anmelden' })).toBeInTheDocument()
})
