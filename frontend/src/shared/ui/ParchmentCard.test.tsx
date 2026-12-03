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

test('a card dialog opened from a parchment card keeps the dark app theme (#415)', () => {
  vi.stubGlobal('fetch', vi.fn())
  const card = { ...savedCommander('Atraxa, Praetors’ Voice'), cardFaces: null }
  render(<AppThemeProvider><ParchmentCard><FullCardView card={card} /></ParchmentCard></AppThemeProvider>)
  fireEvent.click(screen.getByRole('button', { name: `Karte anzeigen: ${card.name}` }))
  const dialog = screen.getByRole('dialog', { name: card.name })
  expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)).toHaveStyle({ color: appTheme.palette.text.primary })
  expect(appTheme.palette.text.primary).not.toBe(parchmentTheme.palette.text.primary)
  vi.unstubAllGlobals()
})
