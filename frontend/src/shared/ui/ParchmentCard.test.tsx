import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import Typography from '@mui/material/Typography'
import { ParchmentCard } from './ParchmentCard'
import { FullCardView } from '../../features/decks/FullCardView'
import { savedCommander } from '../../test/commanderFixtures'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { appTheme, parchmentTheme } from '../../theme/theme'

test('content on the parchment sheet is written in dark ink (#415)', () => {
  render(<AppThemeProvider>
    <Typography>Page text</Typography>
    <ParchmentCard component="article" data-testid="sheet"><Typography>Sheet text</Typography></ParchmentCard>
  </AppThemeProvider>)
  expect(screen.getByTestId('sheet').tagName).toBe('ARTICLE')
  expect(screen.getByText('Sheet text')).toHaveStyle({ color: parchmentTheme.palette.text.primary })
  expect(screen.getByText('Page text')).not.toHaveStyle({ color: parchmentTheme.palette.text.primary })
})

test('the card dialog is a parchment sheet whether opened from a parchment card or the dark page (#501)', () => {
  vi.stubGlobal('fetch', vi.fn())
  const card = { ...savedCommander('Atraxa, Praetors’ Voice'), cardFaces: null }
  for (const onSheet of [true, false]) {
    const view = render(<AppThemeProvider>{onSheet ? <ParchmentCard><FullCardView card={card} /></ParchmentCard> : <FullCardView card={card} />}</AppThemeProvider>)
    fireEvent.click(screen.getByRole('button', { name: `Karte anzeigen: ${card.name}` }))
    const dialog = screen.getByRole('dialog', { name: card.name })
    expect(dialog.closest('[data-parchment-dialog]')).not.toBeNull()
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)).toHaveStyle({ color: parchmentTheme.palette.text.primary })
    view.unmount()
  }
  expect(appTheme.palette.text.primary).not.toBe(parchmentTheme.palette.text.primary)
  vi.unstubAllGlobals()
})

test('only a barrelled card unrolls, with the dialog motion, and it rests once the prop is withdrawn (#469)', () => {
  const view = render(<AppThemeProvider>
    <ParchmentCard barrel unroll data-testid="rolled">Rolled</ParchmentCard>
    <ParchmentCard unroll data-testid="flat">Flat</ParchmentCard>
  </AppThemeProvider>)
  const rolled = screen.getByTestId('rolled')
  expect(rolled).toHaveAttribute('data-parchment-unroll')
  expect(getComputedStyle(rolled).animation).toMatch(/450ms cubic-bezier\(\.2, \.7, \.3, 1\)/)
  expect(screen.getByTestId('flat')).not.toHaveAttribute('data-parchment-unroll')
  view.rerender(<AppThemeProvider><ParchmentCard barrel data-testid="rolled">Rolled</ParchmentCard></AppThemeProvider>)
  expect(screen.getByTestId('rolled')).not.toHaveAttribute('data-parchment-unroll')
  expect(getComputedStyle(screen.getByTestId('rolled')).animation).toBe('')
})
