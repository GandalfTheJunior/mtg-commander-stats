import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { AppShell } from './AppShell'
import { AppThemeProvider } from '../theme/AppThemeProvider'

test('the felt header keeps the wordmark heading and the account menu button accessible', () => {
  render(<AppThemeProvider><MemoryRouter initialEntries={['/dashboard']}>
    <AppShell user={{ id: 'u1', username: 'gandalf' }} notice={null} onLogout={() => {}}>Inhalt</AppShell>
  </MemoryRouter></AppThemeProvider>)
  const header = screen.getByRole('banner')
  expect(header).toHaveAttribute('data-felt-header')
  expect(within(header).getByRole('heading', { level: 1, name: 'MTG Commander Stats' })).toBeInTheDocument()
  expect(within(header).getByRole('button', { name: 'gandalf' })).toHaveAttribute('aria-haspopup', 'menu')
  // The navigation stays outside the felt header.
  expect(within(header).queryByRole('navigation')).toBeNull()
  expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
})
