import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { getContrastRatio } from '@mui/material/styles'
import ListSubheader from '@mui/material/ListSubheader'
import MenuItem from '@mui/material/MenuItem'
import { MENU_EXIT_DURATION, ParchmentMenu } from './ParchmentMenu'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { parchmentTheme } from '../../theme/theme'

const original = window.matchMedia
afterEach(() => { window.matchMedia = original; vi.useRealTimers() })

function Sample({ onPick = () => {} }: { onPick?: (item: string) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return <AppThemeProvider>
    <button type="button" aria-haspopup="menu" aria-expanded={Boolean(anchor)} onClick={event => setAnchor(event.currentTarget)}>Aktionen</button>
    <ParchmentMenu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ list: { 'aria-label': 'Aktionen für Frodo' } }}>
      <ListSubheader>Frodo · Mitglied</ListSubheader>
      {['Zum Admin ernennen', 'Aus Gruppe entfernen'].map(item =>
        <MenuItem key={item} onClick={() => { onPick(item); setAnchor(null) }}>{item}</MenuItem>)}
    </ParchmentMenu>
  </AppThemeProvider>
}

test('the menu is named, focused and written in dark ink from the moment it opens (#468)', () => {
  render(<Sample />)
  fireEvent.click(screen.getByRole('button', { name: 'Aktionen' }))
  const menu = screen.getByRole('menu', { name: 'Aktionen für Frodo' })
  expect(menu.contains(document.activeElement)).toBe(true)
  expect(screen.getByRole('button', { name: 'Aktionen', hidden: true })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Zum Admin ernennen', 'Aus Gruppe entfernen'])
  expect(screen.getByRole('menuitem', { name: 'Zum Admin ernennen' })).toHaveStyle({ color: parchmentTheme.palette.text.primary })
})

test('the rolled edge is decorative and sits beside the list, not among the options (#468)', () => {
  render(<Sample />)
  fireEvent.click(screen.getByRole('button', { name: 'Aktionen' }))
  const roll = document.querySelector('[data-parchment-roll]')!
  expect(roll).toHaveAttribute('aria-hidden', 'true')
  expect(roll.parentElement).toHaveAttribute('data-roll-track')
  expect(roll.parentElement?.parentElement).toHaveClass('MuiMenu-paper')
  expect(screen.getByRole('menu').contains(roll)).toBe(false)
})

test('keyboard selection, Escape and focus return work as on the plain menu (#468)', () => {
  const onPick = vi.fn()
  render(<Sample onPick={onPick} />)
  const trigger = screen.getByRole('button', { name: 'Aktionen' })
  trigger.focus()
  fireEvent.click(trigger)
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' })
  expect(screen.getByRole('menuitem', { name: 'Aus Gruppe entfernen' })).toHaveFocus()
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
  expect(trigger).toHaveFocus()
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('menuitem', { name: 'Zum Admin ernennen' }))
  expect(onPick).toHaveBeenCalledWith('Zum Admin ernennen')
})

test('reopening while the previous menu is still leaving shows one fresh menu (#468)', () => {
  vi.useFakeTimers()
  render(<Sample />)
  const trigger = screen.getByRole('button', { name: 'Aktionen' })
  fireEvent.click(trigger)
  const first = document.querySelector('.MuiMenu-paper')
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
  act(() => { vi.advanceTimersByTime(MENU_EXIT_DURATION / 3) })
  fireEvent.click(trigger)
  expect(document.querySelectorAll('.MuiMenu-paper')).toHaveLength(1)
  // A new sheet, so its unroll starts from the bottom again.
  expect(document.querySelector('.MuiMenu-paper')).not.toBe(first)
  expect(screen.getByRole('menu')).toBeInTheDocument()
})

test('the menu leaves after its short fade (#468)', () => {
  vi.useFakeTimers()
  render(<Sample />)
  fireEvent.click(screen.getByRole('button', { name: 'Aktionen' }))
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
  act(() => { vi.advanceTimersByTime(MENU_EXIT_DURATION + 50) })
  expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument()
})

test('under reduced motion the menu leaves at once (#468)', () => {
  window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
  vi.useFakeTimers()
  render(<Sample />)
  fireEvent.click(screen.getByRole('button', { name: 'Aktionen' }))
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
  act(() => { vi.advanceTimersByTime(1) })
  expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument()
})

test('ink on the sheet and on hovered or pressed options meets WCAG AA; the focus outline stands out (#468)', () => {
  const { palette } = parchmentTheme
  // The darkest grain tone behind text and the darkest edge patina (docs/development/frontend-theme.md), and the solid
  // fills of hovered and pressed options.
  for (const ground of ['#DEBB79', '#CFA964', palette.interaction.hover, palette.interaction.pressed]) {
    expect(getContrastRatio(palette.text.primary, ground)).toBeGreaterThanOrEqual(4.5)
    expect(getContrastRatio(palette.text.secondary, ground)).toBeGreaterThanOrEqual(4.5)
    expect(getContrastRatio(palette.interaction.focus, ground)).toBeGreaterThanOrEqual(3)
  }
})
