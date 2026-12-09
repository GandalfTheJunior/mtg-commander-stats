import { createRef } from 'react'
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import Typography from '@mui/material/Typography'
import { getContrastRatio } from '@mui/material/styles'
import { BronzePlate } from './BronzePlate'
import { BRONZE_TILE, bronzeTexture, plateOffset } from './bronzeSx'
import { StatisticsSeal } from './RateChannel'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { appTheme, bronzeTheme } from '../../theme/theme'

test('content on a bronze plate is engraved in dark ink, the page around it keeps the app theme (#446)', () => {
  render(<AppThemeProvider>
    <Typography>Page text</Typography>
    <BronzePlate component="li" seed="players" data-testid="plate"><Typography>Plate text</Typography></BronzePlate>
  </AppThemeProvider>)
  const plate = screen.getByTestId('plate')
  expect(plate.tagName).toBe('LI')
  expect(plate).toHaveAttribute('data-bronze-plate')
  expect(plate.querySelector('[data-bronze-field]')).toContainElement(screen.getByText('Plate text'))
  expect(screen.getByText('Plate text')).toHaveStyle({ color: bronzeTheme.palette.text.primary })
  expect(screen.getByText('Page text')).not.toHaveStyle({ color: bronzeTheme.palette.text.primary })
})

test('neutral seals on bronze are dark patina enamel with light ink; report seals keep the brass seal (#446)', () => {
  render(<AppThemeProvider>
    <StatisticsSeal label="R" />
    <BronzePlate seed="spotlight"><StatisticsSeal label="B" /></BronzePlate>
  </AppThemeProvider>)
  expect(screen.getByText('B')).toHaveStyle({ color: bronzeTheme.palette.statistics.sealNeutralInk })
  expect(screen.getByText('R')).toHaveStyle({ color: appTheme.palette.statistics.sealInk })
  const { seal, sealNeutralInk } = bronzeTheme.palette.statistics
  expect(getContrastRatio(sealNeutralInk, seal)).toBeGreaterThanOrEqual(4.5)
})

test('the bronze palette keeps the reports unchanged and the engraved ink readable (#446)', () => {
  const { bronze, statistics } = appTheme.palette
  // The dark cards of the reports do not show the bronze lip, and their neutral seal ink is unchanged.
  expect(statistics.edgeLight).toBe('#00000000')
  expect(statistics.sealNeutralInk).toBe(statistics.sealInk)
  // Flat plate colour; the texture's darkest point is measured in the browser test.
  expect(getContrastRatio(bronze.ink, bronze.surface)).toBeGreaterThanOrEqual(4.5)
  expect(getContrastRatio(bronze.inkSecondary, bronze.surface)).toBeGreaterThanOrEqual(4.5)
  expect(bronzeTheme.palette.secondary.main).toBe(bronze.ink)
})

test('the texture is drawn in code, stable, and offset per card (#446)', () => {
  const texture = bronzeTexture(appTheme.palette.bronze)
  expect(texture).toMatch(/^url\("data:image\/svg\+xml,/)
  expect(decodeURIComponent(texture)).toContain("stitchTiles='stitch'")
  expect(bronzeTexture({ ...appTheme.palette.bronze })).toBe(texture)
  expect(plateOffset('players')).toEqual(plateOffset('players'))
  expect(plateOffset('players')).not.toEqual(plateOffset('decks'))
  for (const seed of ['players', 'decks', 'starting-seats', 'group', 'spotlight']) {
    const { x, y } = plateOffset(seed)
    expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(BRONZE_TILE)
    expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThan(BRONZE_TILE)
  }
})

test('the plate root takes the ref and ARIA labelling the report rows and sections need (#446)', () => {
  const ref = createRef<HTMLElement>()
  render(<AppThemeProvider>
    <BronzePlate component="section" aria-labelledby="seat-heading" ref={ref} seed="seats-0" p={2}>
      <h4 id="seat-heading">4 Spieler</h4>
    </BronzePlate>
  </AppThemeProvider>)
  const section = screen.getByRole('region', { name: '4 Spieler' })
  expect(ref.current).toBe(section)
  expect(section).toHaveAttribute('data-bronze-plate')
})
