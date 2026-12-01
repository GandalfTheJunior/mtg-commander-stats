import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { MarblePlaque } from './MarblePlaque'
import { AppThemeProvider } from '../../theme/AppThemeProvider'

test('the marble plate is decorative and leaves its content accessible (#395)', () => {
  const { container } = render(<AppThemeProvider><MarblePlaque><label htmlFor="d">Spieldatum</label><input id="d" /></MarblePlaque></AppThemeProvider>)
  expect(screen.getByRole('textbox', { name: 'Spieldatum' })).toBeInTheDocument()
  const plate = container.querySelector('[data-marble-plaque] > [aria-hidden="true"]')
  expect(plate).not.toBeNull()
  expect(plate).toHaveTextContent('')
  expect(plate?.children).toHaveLength(7)
})
